import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { resolveAgentAppearance, type AgentAppearance } from "@fructa/shared";
import { cn } from "@/lib/utils";
import { fructaCrewAvatarUrl, fructaCrewFruit, type FructaCrewId } from "@/lib/fructa-crew";
import { motionEase, motionSeconds } from "@/lib/onboarding-motion-tokens";
import { SleepingZs } from "./SleepingZs";

type FaceConfig = {
  eyes: readonly [number, number, number][];
  mouth: { x0: number; x1: number; y: number; stroke: number };
};

const FACE_MOTION_SCALE: Partial<Record<FructaCrewId, number>> = {
  banana: 0.7,
};

const FACE_CONFIG: Record<FructaCrewId, FaceConfig> = {
  apple: { eyes: [[194.5, 158.0, 3.8], [157.5, 161.5, 4.0]], mouth: { x0: 167, x1: 189, y: 176.5, stroke: 5.2 } },
  banana: { eyes: [[150.0, 144.0, 3.0], [132.5, 144.5, 3.0]], mouth: { x0: 136, x1: 150, y: 158.0, stroke: 4.2 } },
  cherry: { eyes: [[143.0, 186.0, 3.5], [174.0, 188.0, 3.5]], mouth: { x0: 147, x1: 165, y: 202.0, stroke: 4.2 } },
  orange: { eyes: [[170.5, 141.5, 4.0], [207.5, 140.5, 4.0]], mouth: { x0: 179, x1: 201, y: 158.0, stroke: 4.2 } },
  strawberry: { eyes: [[164.0, 158.5, 3.8], [198.0, 157.5, 3.8]], mouth: { x0: 172, x1: 192, y: 174.0, stroke: 4.2 } },
  pineapple: { eyes: [[149.5, 164.0, 3.2], [175.0, 165.5, 2.8]], mouth: { x0: 153, x1: 168, y: 177.5, stroke: 3.2 } },
  pear: { eyes: [[152.5, 130.0, 3.2], [175.5, 130.0, 3.2]], mouth: { x0: 154, x1: 171, y: 143.0, stroke: 4.2 } },
  watermelon: { eyes: [[166.0, 148.5, 3.8], [196.0, 144.5, 3.8]], mouth: { x0: 174, x1: 192, y: 162.5, stroke: 5.2 } },
  grapes: { eyes: [[173.0, 156.0, 3.5], [194.0, 155.0, 3.5]], mouth: { x0: 176, x1: 192, y: 167.2, stroke: 4.2 } },
  peach: { eyes: [[168.5, 151.0, 4.2], [205.0, 148.5, 3.8]], mouth: { x0: 178, x1: 199, y: 167.0, stroke: 4.2 } },
  avocado: { eyes: [[160.0, 109.0, 3.5], [183.5, 110.0, 3.2]], mouth: { x0: 162, x1: 179, y: 122.5, stroke: 3.2 } },
  carrot: { eyes: [[158.5, 136.5, 3.0], [180.5, 136.5, 3.0]], mouth: { x0: 163, x1: 177, y: 149.0, stroke: 2.8 } },
};

export interface OnboardingCharacterProps {
  appearance: AgentAppearance;
  /** Review is the first step where an agent exists; that is where it wakes. */
  awake: boolean;
  /** Seconds to wait after mounting before the hero starts fading in. */
  enterDelay?: number;
  /** Notifies the wizard when the character has been woken by the user. */
  onWake?: () => void;
  className?: string;
}

/**
 * The onboarding hero: dozing while the agent is being specified, then waking
 * once the wizard reaches Review. The crew drawing stays in full colour the
 * whole way through; the pose change cross-fades between two stacked frames
 * (opacity + transform only) instead of swapping pixels under a grayscale
 * filter transition, which read as a hard cut and a colour wipe.
 */
export function OnboardingCharacter({ appearance, awake, enterDelay = 0, onWake, className }: OnboardingCharacterProps) {
  const identity = resolveAgentAppearance(appearance);
  const fruit = fructaCrewFruit(identity);
  const face = FACE_CONFIG[fruit];
  const eyes = face.eyes;
  const faceMotionScale = FACE_MOTION_SCALE[fruit] ?? 1;
  const [woken, setWoken] = useState(false);
  const effectiveAwake = awake || woken;
  const src = effectiveAwake ? `/avatarsfructa/${fruit}-idle-eyeless.webp` : fructaCrewAvatarUrl(identity, "asleep");
  const fadeEase = motionEase("--onboarding-motion-hero-ease");
  const [shown, setShown] = useState(src);
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const [showZs, setShowZs] = useState(() => !effectiveAwake);
  const [faceLook, setFaceLook] = useState({
    eyes: { x: 0, y: 0 },
    mouth: { x: 0, y: 0 },
  });
  const characterRef = useRef<HTMLDivElement>(null);
  const wasAwakeRef = useRef(effectiveAwake);
  const isWakeTransition = Boolean(
    outgoing?.includes("-asleep") && src.includes("-idle-eyeless"),
  );

  function handlePress() {
    if (!effectiveAwake) {
      setWoken(true);
      onWake?.();
    }
  }

  if (shown !== src) {
    setOutgoing(shown);
    setShown(src);
  }
  useEffect(() => {
    if (!outgoing) return;
    const timer = window.setTimeout(() => setOutgoing(null), isWakeTransition ? 410 : 260);
    return () => window.clearTimeout(timer);
  }, [outgoing, isWakeTransition]);

  useEffect(() => {
    if (!effectiveAwake) {
      setShowZs(true);
      return;
    }
    const timer = window.setTimeout(() => setShowZs(false), 700);
    return () => window.clearTimeout(timer);
  }, [effectiveAwake]);

  useEffect(() => {
    const wasAwake = wasAwakeRef.current;
    wasAwakeRef.current = effectiveAwake;
    if (!effectiveAwake || wasAwake) return;
    const node = characterRef.current;
    if (!node || typeof node.animate !== "function") return;
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    node.animate(
      [
        { transform: "translateY(0) scale(1, 1)" },
        { transform: "translateY(-9px) scale(1.03, 0.97)", offset: 0.38 },
        { transform: "translateY(1px) scale(0.985, 1.02)", offset: 0.72 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [effectiveAwake]);

  useEffect(() => {
    const zeroLook = { eyes: { x: 0, y: 0 }, mouth: { x: 0, y: 0 } };
    if (!effectiveAwake) {
      setFaceLook((previous) =>
        previous.eyes.x === 0 &&
        previous.eyes.y === 0 &&
        previous.mouth.x === 0 &&
        previous.mouth.y === 0
          ? previous
          : zeroLook,
      );
      return;
    }
    const mouthCenterX = (face.mouth.x0 + face.mouth.x1) / 2;
    const mouthCenterY = face.mouth.y;
    const eyeCenterX = eyes.length
      ? eyes.reduce((sum, eye) => sum + eye[0], 0) / eyes.length
      : mouthCenterX;
    const eyeCenterY = eyes.length
      ? eyes.reduce((sum, eye) => sum + eye[1], 0) / eyes.length
      : mouthCenterY;
    const anchors = [
      {
        x: eyeCenterX,
        y: eyeCenterY,
        ampX: 8.8 * faceMotionScale,
        ampY: 6.8 * faceMotionScale,
        tau: 95,
      },
      {
        x: mouthCenterX,
        y: mouthCenterY,
        ampX: 5.8 * faceMotionScale,
        ampY: 4.2 * faceMotionScale,
        tau: 140,
      },
    ];
    let frame = 0;
    let lastTime = 0;
    let targets = anchors.map(() => ({ x: 0, y: 0 }));
    let inner = anchors.map(() => ({ x: 0, y: 0 }));
    let current = anchors.map(() => ({ x: 0, y: 0 }));
    const tick = (now: number) => {
      frame = 0;
      const dt = lastTime ? Math.min(48, now - lastTime) : 16;
      lastTime = now;
      inner = inner.map((entry, index) => {
        const alpha = 1 - Math.exp(-dt / (anchors[index]!.tau * 0.7));
        const target = targets[index]!;
        return {
          x: entry.x + (target.x - entry.x) * alpha,
          y: entry.y + (target.y - entry.y) * alpha,
        };
      });
      current = current.map((entry, index) => {
        const alpha = 1 - Math.exp(-dt / (anchors[index]!.tau * 0.85));
        const target = inner[index]!;
        return {
          x: entry.x + (target.x - entry.x) * alpha,
          y: entry.y + (target.y - entry.y) * alpha,
        };
      });
      setFaceLook((previous) => {
        const next = {
          eyes: { x: current[0]!.x, y: current[0]!.y },
          mouth: { x: current[1]!.x, y: current[1]!.y },
        };
        const changed =
          Math.abs(previous.eyes.x - next.eyes.x) > 0.01 ||
          Math.abs(previous.eyes.y - next.eyes.y) > 0.01 ||
          Math.abs(previous.mouth.x - next.mouth.x) > 0.01 ||
          Math.abs(previous.mouth.y - next.mouth.y) > 0.01;
        return changed ? next : previous;
      });
      const stillMoving = current.some((entry, index) => {
        const target = targets[index]!;
        return Math.hypot(target.x - entry.x, target.y - entry.y) > 0.02;
      });
      if (stillMoving) {
        frame = window.requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };
    const ensureFrame = () => {
      if (!frame) frame = window.requestAnimationFrame(tick);
    };
    const reset = () => {
      targets = anchors.map(() => ({ x: 0, y: 0 }));
      ensureFrame();
    };
    const handleMove = (event: PointerEvent) => {
      const node = characterRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      targets = anchors.map((anchor) => {
        const anchorX = rect.left + (anchor.x / 340) * rect.width;
        const anchorY = rect.top + (anchor.y / 340) * rect.height;
        const dx = event.clientX - anchorX;
        const dy = event.clientY - anchorY;
        const distance = Math.hypot(dx, dy);
        if (distance < 0.01) return { x: 0, y: 0 };
        const strength = Math.min(1, distance / 200);
        return {
          x: (dx / distance) * strength * anchor.ampX,
          y: (dy / distance) * strength * anchor.ampY,
        };
      });
      ensureFrame();
    };
    window.addEventListener("pointermove", handleMove, { passive: true });
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("blur", reset);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [effectiveAwake, eyes, face, faceMotionScale]);

  return (
        <motion.div
          ref={characterRef}
          role={effectiveAwake ? undefined : "button"}
          tabIndex={effectiveAwake ? undefined : 0}
          aria-label={effectiveAwake ? undefined : "Wake up your agent"}
          title={effectiveAwake ? undefined : "Wake up your agent"}
          onClick={effectiveAwake ? undefined : handlePress}
          onKeyDown={effectiveAwake ? undefined : (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handlePress();
            }
          }}
          className={cn(
            "relative inline-grid grid-cols-1 grid-rows-1 place-items-center rounded-full outline-none [will-change:opacity,transform]",
            !effectiveAwake && "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring/50",
            className,
          )}
          initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        duration: motionSeconds("--onboarding-motion-hero-fade"),
        ease: fadeEase,
        delay: enterDelay,
      }}
    >
      <span
        className="relative col-start-1 row-start-1 inline-grid size-full grid-cols-1 grid-rows-1 place-items-center"
        data-fructa-character-state={effectiveAwake ? "idle" : "asleep"}
      >
        {outgoing && outgoing !== src && (
          <img
            src={outgoing}
            alt=""
            draggable={false}
            className={cn(
              "pointer-events-none col-start-1 row-start-1 size-full select-none object-contain",
              isWakeTransition ? "fructa-agent-avatar-wake-exit" : "fructa-agent-avatar-exit",
            )}
          />
        )}
        <img
          key={src}
          src={src}
          alt=""
          draggable={false}
          className={cn(
            "col-start-1 row-start-1 size-full select-none object-contain",
            outgoing && (isWakeTransition ? "fructa-agent-avatar-wake-enter" : "fructa-agent-avatar-enter"),
          )}
        />
        {effectiveAwake && eyes.length > 0 && (
          <motion.svg
            className="pointer-events-none absolute inset-0 z-10 size-full"
            viewBox="0 0 340 340"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.05, ease: "easeOut" }}
          >
            {eyes.map(([cx, cy, r], index) => (
              <circle
                key={index}
                cx={cx + faceLook.eyes.x}
                cy={cy + faceLook.eyes.y}
                r={r}
                fill="#0b0909"
              />
            ))}
            <line
              x1={face.mouth.x0 + face.mouth.stroke / 2 + faceLook.mouth.x}
              x2={face.mouth.x1 - face.mouth.stroke / 2 + faceLook.mouth.x}
              y1={face.mouth.y + faceLook.mouth.y}
              y2={face.mouth.y + faceLook.mouth.y}
              stroke="#0b0909"
              strokeWidth={face.mouth.stroke}
              strokeLinecap="round"
            />
          </motion.svg>
        )}
        {showZs && <SleepingZs exiting={effectiveAwake} />}
      </span>
    </motion.div>
  );
}
