"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { SectionContainer } from "@/components/layout/SectionContainer";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { Button } from "@/components/ui/Button";
import { HandDrawnIcon } from "@/components/ui/HandDrawnIcon";
import { MotionSection } from "@/components/animations/MotionSection";
import { PatternDivider } from "@/components/animations/PatternDivider";
import { PatternWatermark, HandDrawnPlantLine } from "@/components/ui/DecorativePatterns";
import { DecorativeBlob } from "@/components/ui/DecorativeBlobs";
import { STAKEHOLDERS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { IconName } from "@/components/ui/HandDrawnIcon";

const FACE_LABELS = [
  { id: "consumer", accent: "terracotta" as const, icon: "cart" as IconName },
  { id: "farmer", accent: "forest" as const, icon: "farmer" as IconName },
  { id: "distributor", accent: "mango" as const, icon: "truck" as IconName },
  { id: "partner", accent: "indigo" as const, icon: "handshake" as IconName },
  { id: "investor", accent: "earth" as const, icon: "briefcase" as IconName },
  { id: "employee", accent: "terracotta" as const, icon: "user" as IconName },
];

/* Face index mapping (each cube face â†’ stakeholder idx)
   0 front  â†’ customer
   1 right  â†’ farmer
   2 back   â†’ distributor
   3 left   â†’ partner
   4 top    â†’ investor
   5 bottom â†’ employee */
const FACE_ORDER = ["consumer", "farmer", "distributor", "partner", "investor", "employee"];

/* Rotation (degrees) that brings each face to the front of the cube */
const ROT_Y_BY_FACE = [0, -90, -180, 90, 0, 0];
const ROT_X_BY_FACE = [0, 0, 0, 0, -90, 90];

/* Free drag-to-rotate tuning */
const DEG_PER_PX = 0.4; // drag sensitivity
const CLICK_THRESHOLD_PX = 6; // movement beyond this counts as a drag, not a click

/* Shortest angular distance between two angles, in degrees */
function angularDistance(a: number, b: number) {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

function accentColor(id: string) {
  return FACE_LABELS.find((f) => f.id === id)?.accent ?? "terracotta";
}

export function StakeholderCube() {
  const t = useTranslations("sections.stakeholderCube");
  const reduce = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const active = STAKEHOLDERS[activeIdx];
  const activeId = FACE_ORDER[activeIdx];

  /* Rotation motion values — animated whenever the active face changes */
  const mvX = useMotionValue(ROT_Y_BY_FACE[0]);
  const mvY = useMotionValue(ROT_X_BY_FACE[0]);

  const idle = useMemo(
    () => ({ rY: ROT_Y_BY_FACE[activeIdx], rX: ROT_X_BY_FACE[activeIdx] }),
    [activeIdx],
  );

  /* Rotate the cube to the selected face, with a gentle hover parallax on top */
  const [hoverBox, setHoverBox] = useState<{ x: number; y: number } | null>(null);

  /* Free drag-to-rotate.
     Mouse/pen drags are tracked on `window` so the gesture keeps working even
     when the pointer leaves the cube. Touch gets its own non-passive listeners:
     mobile browsers (Android in particular) fire `pointercancel` as soon as they
     suspect a scroll, which would kill the gesture before it starts. */
  const [dragMode, setDragMode] = useState<null | "pointer" | "touch">(null);
  const isDragging = dragMode !== null;
  const boxRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number; rY: number; rX: number } | null>(null);
  const dragDistance = useRef(0);
  const suppressClick = useRef(false);

  /* Settle on the face closest to the angle the cube was released at */
  const settle = useCallback(() => {
    const y = mvX.get();
    const x = mvY.get();
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < FACE_ORDER.length; i++) {
      const dist =
        angularDistance(y, ROT_Y_BY_FACE[i]) + angularDistance(x, ROT_X_BY_FACE[i]);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setActiveIdx(best);
  }, [mvX, mvY]);

  const applyRotation = useCallback(
    (dx: number, dy: number, base: { rY: number; rX: number }) => {
      dragDistance.current = Math.max(dragDistance.current, Math.hypot(dx, dy));
      if (dragDistance.current > CLICK_THRESHOLD_PX) suppressClick.current = true;
      mvX.set(base.rY + dx * DEG_PER_PX);
      mvY.set(base.rX - dy * DEG_PER_PX);
    },
    [mvX, mvY],
  );

  useEffect(() => {
    if (dragMode !== "pointer") return;
    const onMove = (e: PointerEvent) => {
      const start = dragStart.current;
      if (!start) return;
      applyRotation(e.clientX - start.x, e.clientY - start.y, start);
    };
    const onUp = () => {
      dragStart.current = null;
      setDragMode(null);
      setHoverBox(null);
      settle();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragMode, applyRotation, settle]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || reduce) return;
    let start: { x: number; y: number; rY: number; rX: number } | null = null;
    let rotating = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, rY: mvX.get(), rX: mvY.get() };
      rotating = false;
      dragDistance.current = 0;
      suppressClick.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!rotating) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        /* Vertical swipes stay with the page so it can still be scrolled */
        if (Math.abs(dy) > Math.abs(dx)) {
          start = null;
          return;
        }
        rotating = true;
        setDragMode("touch");
        setHoverBox(null);
      }
      /* Stop the browser from taking the gesture over as a scroll */
      if (e.cancelable) e.preventDefault();
      applyRotation(dx, dy, start);
    };

    const onTouchEnd = () => {
      if (!start) return;
      start = null;
      rotating = false;
      setDragMode(null);
      settle();
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [reduce, mvX, mvY, applyRotation, settle]);

  useEffect(() => {
    if (isDragging) return;
    const targetY = idle.rY + (hoverBox ? (hoverBox.x - 0.5) * 28 : 0);
    const targetX = idle.rX + (hoverBox ? (hoverBox.y - 0.5) * -20 : 0);
    if (reduce) {
      mvX.set(targetY);
      mvY.set(targetX);
      return;
    }
    const yCtrl = animate(mvX, targetY, { type: "spring", stiffness: 140, damping: 20 });
    const xCtrl = animate(mvY, targetX, { type: "spring", stiffness: 140, damping: 20 });
    return () => {
      yCtrl.stop();
      xCtrl.stop();
    };
  }, [hoverBox, idle, mvX, mvY, reduce, isDragging]);

  const onBoxPointerDown = (e: React.PointerEvent) => {
    /* Touch is handled by the dedicated touch listeners below */
    if (reduce || e.pointerType === "touch") return;
    dragDistance.current = 0;
    suppressClick.current = false;
    dragStart.current = { x: e.clientX, y: e.clientY, rY: mvX.get(), rX: mvY.get() };
    setDragMode("pointer");
    setHoverBox(null);
  };

  const onBoxPointerMove = (e: React.PointerEvent) => {
    if (dragStart.current || e.pointerType !== "mouse") return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    setHoverBox({ x, y });
  };

  const CUBE_SIZE = 320; // px (desktop)
  const FACE = CUBE_SIZE;
  const HALF = CUBE_SIZE / 2;

  const faceTransforms = [
    `translateZ(${HALF}px)`,
    `rotateY(90deg) translateZ(${HALF}px)`,
    `rotateY(180deg) translateZ(${HALF}px)`,
    `rotateY(-90deg) translateZ(${HALF}px)`,
    `rotateX(90deg) translateZ(${HALF}px)`,
    `rotateX(-90deg) translateZ(${HALF}px)`,
  ];

  const accentText =
    accentColor(activeId) === "terracotta"
      ? "text-terracotta-600"
      : accentColor(activeId) === "forest"
        ? "text-forest-700"
        : accentColor(activeId) === "mango"
          ? "text-mango-500"
          : accentColor(activeId) === "indigo"
            ? "text-indigo-700"
            : "text-earth-600";

  const accentBg =
    accentColor(activeId) === "terracotta"
      ? "bg-terracotta-500"
      : accentColor(activeId) === "forest"
        ? "bg-forest-600"
        : accentColor(activeId) === "mango"
          ? "bg-mango-500"
          : accentColor(activeId) === "indigo"
            ? "bg-indigo-700"
            : "bg-earth-600";

  const ringBorder =
    accentColor(activeId) === "terracotta"
      ? "border-terracotta-500/60"
      : accentColor(activeId) === "forest"
        ? "border-forest-600/60"
        : accentColor(activeId) === "mango"
          ? "border-mango-500/60"
          : accentColor(activeId) === "indigo"
            ? "border-indigo-700/60"
            : "border-earth-600/60";

  return (
    <>
      <PatternDivider
        pattern="mudcloth"
        thickness="medium"
        eyebrow={t("dividerEyebrow")}
        eyebrowAccent="terracotta"
      />

      <MotionSection
        id="stakeholders"
        className="relative py-24 sm:py-28 bg-cream-50 overflow-hidden"
      >
        <PatternWatermark pattern="mudcloth" opacity={0.05} />
        <DecorativeBlob color="mango" size="md" opacity={0.15} top="-6%" left="4%" />
        <DecorativeBlob color="indigo" size="lg" opacity={0.08} bottom="-12%" right="-6%" />

        <SectionContainer size="wide" className="relative">
          {/* ====== Intro ====== */}
          <div className="text-center mb-14 sm:mb-18 max-w-3xl mx-auto">
            <Eyebrow accent="indigo" className="mb-5">
              {t("eyebrow")}
            </Eyebrow>
            <h2 className="font-display font-black text-display-1 leading-[0.98] text-balance">
              {t("heading")}
            </h2>
            <p className="mt-6 font-sans text-body-lg text-charcoal-700">
              {t("description")}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            {/* ====== LEFT 55% â€” Cube ====== */}
            <div className="lg:col-span-7 order-2 lg:order-1">
              <div
                aria-hidden={false}
                role="img"
                aria-label={t("cubeAriaLabel", { face: t(`stakeholders.${activeId}.label`) })}
                className={cn(
                  "relative mx-auto flex h-[420px] w-full select-none items-center justify-center touch-pan-y sm:h-[560px]",
                  !reduce && (isDragging ? "cursor-grabbing" : "cursor-grab"),
                )}
                ref={boxRef}
                style={{ perspective: reduce ? "none" : "1600px" }}
                onPointerDown={reduce ? undefined : onBoxPointerDown}
                onPointerMove={reduce ? undefined : onBoxPointerMove}
                onPointerLeave={() => !dragStart.current && setHoverBox(null)}
              >
                {/* Outer glow rings */}
                <div
                  aria-hidden
                  className={cn(
                    "absolute w-[420px] h-[420px] rounded-full ring-2 opacity-60 animate-pulse-slow",
                    ringBorder,
                  )}
                />
                <div
                  aria-hidden
                  className={cn(
                    "absolute w-[520px] h-[520px] rounded-full border border-dashed opacity-40 animate-pulse-slow",
                    ringBorder,
                  )}
                  style={{ animationDelay: "0.8s" }}
                />

                {/* Cube itself */}
                <div className="scale-[0.8] min-[360px]:scale-[0.9] sm:scale-100">
                <motion.div
                  style={{
                    width: CUBE_SIZE,
                    height: CUBE_SIZE,
                    position: "relative",
                    transformStyle: "preserve-3d",
                    rotateY: mvX,
                    rotateX: mvY,
                    transition: reduce ? "all 0.35s ease" : undefined,
                  }}
                >
                  {FACE_ORDER.map((faceId, i) => {
                    const accent = accentColor(faceId);
                    const isActive = i === activeIdx;

                    /* Per-face pattern + bg gradient */
                    const faceBg =
                      i === 0
                        ? "from-terracotta-50 via-cream-50 to-mango-50 bg-kente"
                        : i === 1
                          ? "from-forest-50 via-cream-50 to-terracotta-50 bg-mudcloth"
                          : i === 2
                            ? "from-mango-50 via-cream-50 to-terracotta-50 bg-ankara"
                            : i === 3
                              ? "from-indigo-50 via-cream-50 to-mango-50 bg-bogolan"
                              : i === 4
                                ? "from-terracotta-50 via-mango-50 to-cream-50 bg-woven"
                                : "from-forest-50 via-cream-50 to-indigo-50 bg-kente";

                    return (
                      <button
                        type="button"
                        key={faceId}
                        onClick={() => {
                          if (suppressClick.current) return;
                          setActiveIdx((prev) => (prev + 1) % FACE_ORDER.length);
                        }}
                        aria-label={t("faceAriaLabel", { label: t(`stakeholders.${faceId}.label`) })}
                        aria-pressed={isActive}
                        className={cn(
                          "absolute inset-0 flex flex-col items-center justify-center p-8 rounded-soft-lg",
                          "backface-hidden bg-cream-50 cursor-grab active:cursor-grabbing",
                          "text-charcoal-900",
                          "transition-colors duration-500",
                          isActive
                            ? "ring-2 ring-offset-2 ring-offset-cream-50 ring-charcoal-900 shadow-[0_20px_60px_-20px_rgba(26,26,26,0.35)]"
                            : "ring-1 ring-charcoal-900/10 shadow-card",
                        )}
                        style={{
                          transform: faceTransforms[i],
                          width: FACE,
                          height: FACE,
                          backfaceVisibility: "hidden",
                        }}
                      >
                        {/* pattern watermark */}
                        <div
                          aria-hidden
                          className={cn(
                            "absolute inset-0 bg-gradient-to-br opacity-10",
                            faceBg,
                          )}
                        />
                        <div
                          aria-hidden
                          className="absolute inset-0 rounded-soft-lg"
                          style={{
                            background:
                              "linear-gradient(160deg, rgba(255,255,255,0.55), rgba(255,255,255,0.1))",
                          }}
                        />
                        {/* corner triangles */}
                        <span
                          aria-hidden
                          className={cn(
                            "absolute top-0 left-0 w-6 h-6",
                            accent === "terracotta"
                              ? "bg-terracotta-500"
                              : accent === "forest"
                                ? "bg-forest-600"
                                : accent === "mango"
                                  ? "bg-mango-500"
                                  : accent === "indigo"
                                    ? "bg-indigo-700"
                                    : "bg-earth-600",
                          )}
                          style={{ clipPath: "polygon(0 0, 100% 0, 0 100%)" }}
                        />
                        <span
                          aria-hidden
                          className={cn(
                            "absolute bottom-0 right-0 w-6 h-6",
                            accent === "terracotta"
                              ? "bg-terracotta-500"
                              : accent === "forest"
                                ? "bg-forest-600"
                                : accent === "mango"
                                  ? "bg-mango-500"
                                  : accent === "indigo"
                                    ? "bg-indigo-700"
                                    : "bg-earth-600",
                          )}
                          style={{ clipPath: "polygon(100% 100%, 0 100%, 100% 0)" }}
                        />

                        <div className="relative text-center">
                          <div className="flex items-center justify-center mb-5">
                            <HandDrawnIcon
                              name={FACE_LABELS[i].icon}
                              size={54}
                              color={accent}
                              withFrame
                            />
                          </div>
                          <p
                            className={cn(
                              "font-mono text-label uppercase tracking-[0.16em] mb-2",
                              accentText,
                            )}
                          >
                            {t(`stakeholders.${faceId}.label`)}
                          </p>
                          <h3 className="font-display font-black text-heading-2 leading-[1.05] mb-2">
                            {t(`faces.${FACE_LABELS[i].id}`)}
                          </h3>
                          <p className="font-sans text-body-sm text-charcoal-700 leading-relaxed max-w-[220px]">
                            {t(`stakeholders.${faceId}.description`)}
                          </p>
                          <p
                            aria-hidden
                            className="mt-4 inline-flex items-center font-mono text-micro uppercase tracking-[0.16em] text-charcoal-700/70"
                          >
                            <span className={cn("mr-2 w-5 h-[2px]", accentBg)} />
                            {t("face")}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </motion.div>
                </div>

                {/* Bottom decorative plant */}
                <HandDrawnPlantLine
                  variant="leaf"
                  size={120}
                  className="absolute left-2 bottom-0 text-terracotta-600/50"
                />
                <HandDrawnPlantLine
                  variant="shea"
                  size={108}
                  className="absolute right-4 bottom-6 text-forest-700/50"
                />
              </div>

              {/* 6 face pill selector */}
              <div className="mt-4 sm:mt-8 max-w-2xl mx-auto">
                <div className="flex justify-center mb-3">
                  <HandDrawnIcon name="cart" size={32} color="terracotta" withFrame />
                </div>
                <p className="text-center font-mono text-micro uppercase tracking-[0.16em] text-charcoal-700/70 mb-4">
                  {t("hint")}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {STAKEHOLDERS.map((s, i) => {
                    const a = accentColor(FACE_ORDER[i]);
                    const activeNow = i === activeIdx;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setActiveIdx(i)}
                        aria-pressed={activeNow}
                        className={cn(
                          "group inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-sans font-bold uppercase tracking-[0.08em] text-xs sm:text-[0.72rem] border transition-all duration-300",
                          activeNow
                            ? a === "terracotta"
                              ? "bg-terracotta-500 text-cream-50 border-terracotta-500 shadow-card"
                              : a === "forest"
                                ? "bg-forest-700 text-cream-50 border-forest-700 shadow-card"
                                : a === "mango"
                                  ? "bg-mango-500 text-charcoal-900 border-mango-500 shadow-card"
                                  : a === "indigo"
                                    ? "bg-indigo-700 text-cream-50 border-indigo-700 shadow-card"
                                    : "bg-earth-600 text-cream-50 border-earth-600 shadow-card"
                            : "bg-cream-50 text-charcoal-700 border-charcoal-900/10 hover:text-charcoal-900 hover:border-terracotta-500/40",
                        )}
                      >
                        <HandDrawnIcon
                          name={FACE_LABELS[i].icon}
                          size={18}
                          color={a}
                          withFrame={false}
                          className={activeNow ? "!text-current" : ""}
                        />
                        {t(`stakeholders.${s.id}.label`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ====== RIGHT 45% â€” Dynamic content panel ====== */}
            <motion.div
              key={active.id}
              initial={reduce ? {} : { opacity: 0, x: 30, filter: "blur(8px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              transition={{ type: "spring", stiffness: 200, damping: 22 } as any}
              className="lg:col-span-5 order-1 lg:order-2"
            >
              <div className="relative rounded-soft-lg bg-white/70 border border-cream-100 shadow-card overflow-hidden p-7 sm:p-8">
                <div
                  aria-hidden
                  className="absolute inset-0 bg-woven opacity-[0.08]"
                />
                <div
                  aria-hidden
                  className={cn(
                    "absolute -top-10 -right-10 w-48 h-48 rounded-full blur-3xl opacity-40 animate-blob-drift",
                    accentColor(activeId) === "terracotta"
                      ? "bg-terracotta-500"
                      : accentColor(activeId) === "forest"
                        ? "bg-forest-600"
                        : accentColor(activeId) === "mango"
                          ? "bg-mango-400"
                          : accentColor(activeId) === "indigo"
                            ? "bg-indigo-700"
                            : "bg-earth-600",
                  )}
                />

                <div className="relative">
                  <div className="flex items-center justify-between mb-6">
                    <div className="inline-flex">
                      <HandDrawnIcon
                        name={FACE_LABELS[activeIdx].icon}
                        size={52}
                        color={accentColor(activeId)}
                        withFrame
                      />
                    </div>
                    <p className="font-mono text-label uppercase tracking-[0.16em] text-charcoal-700/60">
                      {t("panel")}
                    </p>
                  </div>

                  <Eyebrow
                    accent={
                      (accentColor(activeId) === "earth"
                        ? "terracotta"
                        : accentColor(activeId)) as
                        | "terracotta"
                        | "mango"
                        | "forest"
                        | "indigo"
                    }
                    className="mb-3"
                  >
                    {t(`stakeholders.${activeId}.label`)}
                  </Eyebrow>

                  <h3
                    className="font-display font-black text-heading-hero leading-tight mb-5"
                    dangerouslySetInnerHTML={{ __html: t(`stakeholders.${activeId}.headline`) }}
                  />

                  <p
                    className="font-sans text-body-lg text-charcoal-700 leading-relaxed mb-8"
                    dangerouslySetInnerHTML={{ __html: t(`stakeholders.${activeId}.description`) }}
                  />

                  <div className="flex flex-wrap gap-3.5">
                    <Button
                      href={active.ctaHref}
                      variant={activeIdx === 0 ? "primary" : activeIdx === 4 ? "dark" : "secondary"}
                      size="lg"
                      ariaLabel={t(`stakeholders.${activeId}.ctaLabel`)}
                    >
                      {t(`stakeholders.${activeId}.ctaLabel`)}
                    </Button>
                    <Button
                      href="/contact"
                      variant="ghost"
                      size="lg"
                      ariaLabel={t("talkToTeam")}
                    >
                      {t("talkToTeam")}
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </SectionContainer>
      </MotionSection>
    </>
  );
}
