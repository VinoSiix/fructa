import { motion, useReducedMotion } from "motion/react";

import { cn } from "../../lib/utils";

/**
 * Sleep marks drifting off the dormant agent.
 *
 * Three hand-drawn z's sit in a fixed diagonal plume to the upper right of the
 * character's head. Each mark breathes through the same short fade-rise loop,
 * staggered by a beat, so the plume always reads as one clear "z z Z" rather
 * than a random tangle. The marks are stroked paths rather than typographic
 * glyphs so their weight matches the crew art instead of looking pasted on.
 *
 * Decorative and announced to nobody: the state it depicts is already carried
 * by the step's own copy.
 */

type ZGlyph = {
  size: number;
  /** Offset inside the 64×64 plume box, bottom-left to top-right. */
  x: number;
  y: number;
  tilt: number;
  /** Stagger in seconds. */
  delay: number;
  driftX: number;
  driftY: number;
};

const Z_GLYPHS: readonly ZGlyph[] = [
  { size: 13, x: 2, y: 39, tilt: -8, delay: 0, driftX: 3, driftY: -7 },
  { size: 18, x: 19, y: 22, tilt: 3, delay: 0.38, driftX: 4, driftY: -8 },
  { size: 25, x: 38, y: 2, tilt: -3, delay: 0.76, driftX: 4, driftY: -9 },
];

const Z_LOOP_SECONDS = 2.8;

function ZMark({ glyph, exiting }: { glyph: ZGlyph; exiting: boolean }) {
  return (
    <motion.span
      className="absolute text-foreground/60 select-none"
      style={{
        left: glyph.x,
        top: glyph.y,
        width: glyph.size,
        height: glyph.size,
        rotate: `${glyph.tilt}deg`,
      }}
      animate={exiting ? {
        opacity: 0,
        x: glyph.driftX + 18,
        y: glyph.driftY - 20,
        scale: 1.08,
      } : {
        opacity: [0, 0.95, 0.95, 0],
        x: [0, glyph.driftX],
        y: [2, glyph.driftY],
        scale: [0.92, 1.04],
      }}
      transition={exiting ? {
        duration: 0.58,
        delay: glyph.delay * 0.12,
        ease: [0.22, 1, 0.36, 1],
      } : {
        duration: Z_LOOP_SECONDS,
        delay: glyph.delay,
        repeat: Infinity,
        ease: "easeInOut",
        opacity: {
          duration: Z_LOOP_SECONDS,
          delay: glyph.delay,
          repeat: Infinity,
          times: [0, 0.22, 0.6, 1],
        },
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-full">
        <path
          d="M4.5 5.5h15L4.5 18.5h15"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </motion.span>
  );
}

/**
 * Positioned absolutely over the caller's capsule, which must be `relative`.
 * The plume sits clear of the silhouette at the upper-right crown so the marks
 * read as rising off the head instead of landing on it.
 */
export function SleepingZs({ className, exiting = false }: { className?: string; exiting?: boolean }) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) return null;

  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute left-[67%] top-[1%] size-16", className)}
    >
      {Z_GLYPHS.map((glyph) => (
        <ZMark key={`${glyph.size}-${glyph.x}`} glyph={glyph} exiting={exiting} />
      ))}
    </span>
  );
}
