import type { AgentAppearance, CharacterPaletteId, CharacterState } from "../agent-appearance.js";
import { definitionOf, sampleDefinition, type Beat, type Character, type Definition, type Expression, type Eye, type Mouth, type Pose, type Sample } from "./model.js";
import { CAP_V1_COLORS } from "./palette-tokens.js";
import { FRUCTA_CHARACTER as SOURCE_CHARACTER } from "./character.js";

/**
 * Fructa's agent species: a calm, minimal orb instead of the original cap
 * mascot. Fructa agents communicate state with their eyes, posture and motion;
 * props, tears, tongues, blush and teeth are removed so an operations screen
 * stays quiet while a team of agents works.
 */
const FRUCTA_EYE: Record<string, Eye> = {
  idle: "dot",
  listen: "wide",
  think: "half-lidded",
  work: "half-lidded",
  happy: "arc-up",
  confused: "soft",
  sleep: "arc-down",
  sad: "dot",
  tear: "arc-down",
  play: "wink",
  loading: "closed",
};

const FRUCTA_SMILE: Record<string, true> = { idle: true, happy: true, play: true };

function fructaPose(pose: Pose, expressionId: string): Pose {
  const mouth: Mouth = FRUCTA_SMILE[expressionId] ? "smile" : "line";
  return {
    ...pose,
    eye: FRUCTA_EYE[expressionId] ?? "dot",
    mouth,
    prop: "none",
    propSize: 1,
    propCount: 0,
    propOutward: 1,
    brows: "none",
    browStroke: 1,
    browLength: 1,
    blush: 0,
    eyeSize: 1,
    eyeHeight: 1,
    spacing: 1.04,
    eyeTilt: 0,
    leftScale: 1,
    rightScale: 1,
    leftX: 0,
    rightX: 0,
    leftY: 0,
    rightY: 0,
    leftRotation: 0,
    rightRotation: 0,
    mouthWidth: mouth === "line" ? 0.58 : 0.88,
    mouthOpen: Math.min(pose.mouthOpen, 0.55),
    faceScale: 0.76,
    faceY: 0,
    tongue: false,
    teeth: false,
    drool: false,
    cheeks: false,
    tears: false,
    mouthStroke: 1.4,
  };
}

function fructaExpression(expression: Expression): Expression {
  return {
    ...expression,
    beats: expression.beats.map((beat): Beat => ({
      ...beat,
      pose: fructaPose(beat.pose, expression.id),
    })),
  };
}

const FRUCTA_CHARACTER: Character = {
  ...SOURCE_CHARACTER.character,
  id: "fructa-agent-v1",
  name: "Fructa agent",
  shape: "sphere",
  motion: 0.38,
  speed: 1,
  followCursor: true,
  followRotation: true,
  elevation: 0.085,
};

const FRUCTA_EXPRESSIONS = SOURCE_CHARACTER.expressions.map(fructaExpression);

/**
 * One agent species, every palette: the Fructa orb recoloured with the agent's
 * palette (or the presentation-only gray). Body and eye following are on for
 * live placements; static portraits override them per render.
 */
export function characterDefinition(appearance: AgentAppearance, muted = false): Definition {
  const colors = CAP_V1_COLORS[(muted ? "muted-dream" : appearance.paletteId) as CharacterPaletteId];
  const character = { ...FRUCTA_CHARACTER, color: colors.a, color2: colors.b };
  const definition = definitionOf(
    {
      version: 1,
      name: "Fructa",
      characters: [character],
      expressions: FRUCTA_EXPRESSIONS,
      animations: SOURCE_CHARACTER.animations,
    },
    character,
  );
  for (const animation of definition.animations) if (animation.id === "happy") animation.loop = false;
  return definition;
}
export function animationId(state: CharacterState) { return state === "success" ? "happy" : state === "rest" ? "idle" : state; }
/** A fixed sample per state for still portraits; rest is the idle expression's first beat, held. */
export function characterStill(definition: Definition, state: CharacterState): Sample {
  if (state === "rest") {
    const idle = definition.expressions.find((e) => e.id === "idle") ?? definition.expressions[0]!;
    return { pose: { ...idle.beats[0]!.pose }, blink: 0, bob: 0, breathe: 0, expressionId: idle.id, beatIndex: 0, stepIndex: 0, faceLayers: undefined };
  }
  return sampleDefinition(definition, animationId(state), 0.6);
}
