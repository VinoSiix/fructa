import type { AgentAppearance, CharacterState } from "@fructa/shared";

/**
 * Fructa's agent crew: twelve illustrated produce characters that stand in for
 * the old rendered mascot. An agent's existing palette chooses which crew
 * member it is (so a persisted appearance keeps the same face across reloads
 * and devices), and its runtime state chooses the drawing.
 */

export const FRUCTA_CREW = [
  { id: "banana", name: "Banana", role: "Long-run operator" },
  { id: "apple", name: "Apple", role: "Coordinator" },
  { id: "pear", name: "Pear", role: "Builder" },
  { id: "orange", name: "Orange", role: "Chat host" },
  { id: "strawberry", name: "Strawberry", role: "Scout" },
  { id: "cherry", name: "Cherry", role: "Reviewer" },
  { id: "grapes", name: "Grapes", role: "Parallel workers" },
  { id: "peach", name: "Peach", role: "Support" },
  { id: "avocado", name: "Avocado", role: "QA" },
  { id: "watermelon", name: "Watermelon", role: "Planner" },
  { id: "carrot", name: "Carrot", role: "Runner" },
  { id: "pineapple", name: "Pineapple", role: "Architect" },
] as const;

export type FructaCrewId = (typeof FRUCTA_CREW)[number]["id"];
export type FructaCrewPose = "idle" | "working" | "thinking" | "waiting" | "asleep" | "done";

/** Stable palette → crew mapping. Names that point at a fruit keep it. */
const CREW_BY_PALETTE: Record<string, FructaCrewId> = {
  "bubblegum-sky": "strawberry",
  "pink-lemonade": "watermelon",
  "orchid-peach": "peach",
  "coral-mint": "apple",
  "lime-lagoon": "pear",
  "arctic-blue": "grapes",
  "solar-flare": "pineapple",
  "violet-ember": "grapes",
  "deep-tide": "avocado",
  "coral-current": "orange",
  "golden-hour": "banana",
  "tangerine-cobalt": "carrot",
  "electric-grove": "pear",
  "flamingo-jade": "strawberry",
  "cherry-pop": "cherry",
  "turquoise-cherry": "cherry",
  "ultraviolet-tide": "grapes",
};

const POSE_BY_STATE: Record<CharacterState, FructaCrewPose> = {
  rest: "idle",
  idle: "idle",
  listening: "idle",
  thinking: "thinking",
  working: "working",
  success: "done",
  confused: "idle",
  sleepy: "asleep",
  loading: "thinking",
};

export function fructaCrewFruit(appearance: AgentAppearance): FructaCrewId {
  return CREW_BY_PALETTE[appearance.paletteId] ?? "apple";
}

export function fructaCrewPose(state: CharacterState = "idle"): FructaCrewPose {
  return POSE_BY_STATE[state] ?? "idle";
}

export function fructaCrewAvatarUrl(appearance: AgentAppearance, pose: FructaCrewPose = "idle"): string {
  return `/avatarsfructa/${fructaCrewFruit(appearance)}-${pose}.webp`;
}

/** Clean circular face icon for dense rows, chips and mentions. */
export function fructaCrewHeadUrl(appearance: AgentAppearance): string {
  return `/avatarsfructa/head-${fructaCrewFruit(appearance)}.webp`;
}
