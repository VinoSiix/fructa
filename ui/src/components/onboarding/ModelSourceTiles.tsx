import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";

import { Cpu, Ellipsis, Search } from "lucide-react";
import { cn } from "../../lib/utils";
import {
  SOURCE_EXIT_FADE,
  SOURCE_COLLAPSE_MOVE,
  TAG_SWAP_ENTER,
  TAG_SWAP_EXIT,
  TAG_SWAP_TRAVEL,
} from "./onboarding-motion";

/**
 * The connect step's row of model sources, and the tag under each one saying
 * which credential the source would be reached with.
 *
 * Presentational only — the caller owns which source is picked and which
 * credential mode is in force, because both outlive this row: the mode is set
 * by a checkbox that sits below it, and the selection drives the step's CTA.
 */

/** How a source gets authenticated. Every tile is in the same mode at once. */
export type CredentialMode = "subscription" | "api";
export type ModelConnectionMode = CredentialMode | "advanced";

export type ModelSource = {
  id: string;
  label: string;
  /** The brand mark, rendered into a 30px square. */
  icon: ReactNode;
  /** Override the row's credential mode; null leaves the tag slot empty. */
  credentialMode?: ModelConnectionMode | null;
  /** Number-pad shortcut, including 0 for local. */
  shortcut?: number;
  /** Backing adapter type when the tile id is a product-facing alias. */
  adapterType?: string;
  /** Secondary source revealed from the number pad's More control. */
  more?: boolean;
  /** Grouping inside the More searchable list. */
  moreGroup?: "harness" | "provider";
  /** Short supporting line shown in the More list. */
  description?: string;
  /** Extra search terms for the More list. */
  searchTerms?: string;
};

export const otherModelsTile: ModelSource = {
  id: "other",
  label: "Other Models",
  icon: <Cpu className="size-5" />,
};

export function AccountProviderTiles({ source, mode, onOtherModels }: {
  source: ModelSource;
  mode: ModelConnectionMode;
  onOtherModels: () => void;
}) {
  return <ModelSourceTiles label="Connect your model provider" sources={[source, otherModelsTile]}
    selectedId={source.id} mode={mode} collapsed={false} animateLayout={false}
    onSelect={id => { if (id === otherModelsTile.id) onOtherModels(); }} />;
}

const CREDENTIAL_TAG_LABEL: Record<ModelConnectionMode, string> = {
  subscription: "Subscription",
  api: "API key",
  advanced: "Custom Gateway",
};

/**
 * The credential tag, swapping in a fixed-height slot.
 *
 * The slot has to hold its height whatever is in it: the tag is the last line
 * of the tile, and a label that measured itself would resize the tile mid-swap
 * and nudge the two beside it. `overflow-hidden` is doing real work too — it is
 * what makes the outgoing label fall out of frame rather than slide past the
 * tile's padding and over the row below.
 */
export function CredentialTag({ mode, animateLayout = true, layoutDependency }: {
  mode: ModelConnectionMode;
  animateLayout?: boolean;
  layoutDependency?: string;
}) {
  return (
    <span className="relative flex h-4 w-full items-center justify-center overflow-hidden text-(length:--text-micro) text-muted-foreground">
      <AnimatePresence initial={false} mode="sync">
        <motion.span
          key={mode}
          className="absolute inset-0 flex items-center justify-center whitespace-nowrap"
          initial={{ opacity: 0, y: TAG_SWAP_TRAVEL }}
          animate={{ opacity: 1, y: 0, transition: TAG_SWAP_ENTER }}
          exit={{ opacity: 0, y: TAG_SWAP_TRAVEL, transition: TAG_SWAP_EXIT }}
        >
          <motion.span layout={animateLayout && "position"} layoutDependency={layoutDependency} transition={SOURCE_COLLAPSE_MOVE}>
            {CREDENTIAL_TAG_LABEL[mode]}
          </motion.span>
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function ModelSourceTile({
  source,
  mode,
  selected,
  onSelect,
  buttonRef,
   settling,
   animateLayout,
   layoutDependency,
   shortcut,
  dense,
}: {
  source: ModelSource;
  mode: ModelConnectionMode | null;
  selected: boolean;
  onSelect: () => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
  settling: boolean;
  animateLayout: boolean;
   layoutDependency: string;
   shortcut?: number;
  dense?: boolean;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-keyshortcuts={shortcut !== undefined ? String(shortcut) : undefined}
      data-source-shortcut={shortcut}
      onClick={onSelect}
      className={cn(
        "onboarding-source-tile relative flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-1.5 self-stretch rounded-md border py-2.5",
        dense ? "px-1.5" : "px-3",
        // Longer while the row is settling back to its default. Dropping the
        // selection is the last thing that happens on the way out, and at the
        // interaction duration it landed as a colour swap after everything else
        // had stopped — a cut rather than a release. Across the tile's travel
        // it reads as the choice being let go.
        "transition-(--tp-border-color-background-color) ease-(--motion-ease-standard)",
        settling ? "duration-(--motion-duration-slow)" : "duration-(--motion-duration-fast)",
        // Focus is a ring, never a border. The stroke has exactly one job here
        // and lending it to focus as well would mean tabbing across the row
        // looked like picking every tile in turn.
        "outline-none focus-visible:ring-ring/50 focus-visible:ring-(length:--rad-3)",
        // Selection is a lighter surface *and* a brighter edge. An earlier pass
        // here used the fill alone, reasoning that a bright stroke on one tile
        // made the row read as one outlined object beside a plain one. The
        // design does both, and it is right: at these sizes one step of fill is
        // too quiet to answer "which did I pick?" from across the screen, and
        // the stroke is what carries it.
        //
        // Hover stops short of the selected fill, so pointing at a tile says
        // "this one is live" rather than "this one is chosen".
        selected
          ? "border-foreground/40 bg-accent"
          : "border-border bg-card hover:bg-accent/40",
      )}
    >
      <motion.span
        layout={animateLayout && "position"}
        layoutDependency={layoutDependency}
        transition={SOURCE_COLLAPSE_MOVE}
        className="onboarding-source-icon flex size-(--sz-30px) shrink-0 items-center justify-center"
      >
        {source.icon}
      </motion.span>
      {/*
        One step up the named ladder each — the source name from text-xs (12px)
        to --text-compact (13px), the tag under it from --text-nano (10px) to
        --text-micro (11px), keeping the two a step apart. Both use the
        font-size-only token form, so the line box comes from the tile's own
        rhythm rather than the Tailwind scale's paired line-height.
      */}
      <motion.span
        layout={animateLayout && "position"}
        layoutDependency={layoutDependency}
        transition={SOURCE_COLLAPSE_MOVE}
        className={cn(
          "onboarding-source-label font-medium text-foreground",
          dense ? "text-xs" : "text-(length:--text-compact)",
        )}
      >
        {source.label}
      </motion.span>
      {mode ? <CredentialTag mode={mode} animateLayout={animateLayout} layoutDependency={layoutDependency} /> : null}
      {shortcut !== undefined ? (
        <span
          aria-hidden="true"
          data-shortcut={shortcut}
          className="onboarding-source-shortcut absolute right-2 top-2 grid size-5 place-items-center rounded-[5px] border border-border/80 bg-background/40 font-mono text-[10px] font-medium leading-none text-muted-foreground"
        />
      ) : null}
    </button>
  );
}

export function ModelSourceTiles({
  sources,
  mode = null,
  selectedId,
  onSelect,
  label,
  collapsed = false,
  settling = false,
   animateLayout = true,
   keyboardNumbers = false,
   numpad = false,
}: {
  sources: ModelSource[];
  /** Optional credential tag shown below each tile. Omit on provider-picker steps. */
  mode?: ModelConnectionMode | null;
  /** `null` before anything has been picked — the step opens this way. */
  selectedId: string | null;
  onSelect: (id: string) => void;
  label: string;
  /**
   * Show only the chosen source, centred.
   *
   * The row is a question, and once a sign-in is running it has been answered —
   * leaving the alternative on screen invites a press that would have to cancel
   * a live server session to honour. Collapsing says the choice is made without
   * disabling anything, which reads better than a greyed-out tile.
   */
  collapsed?: boolean;
  /**
   * The row is returning to its default. Only changes how long the selected
   * styling takes to leave — see the tile's own note.
   */
  settling?: boolean;
  animateLayout?: boolean;
   /** Show 1-9 keycaps and advertise the matching number shortcuts. */
   keyboardNumbers?: boolean;
   /** Lay the sources out as a 3-column number pad with 0 on the bottom row. */
   numpad?: boolean;
}) {
  const tiles = useRef(new Map<string, HTMLButtonElement>());
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreQuery, setMoreQuery] = useState("");
  const moreSearchRef = useRef<HTMLInputElement>(null);
  const primarySources = sources.filter((source) => !source.more);
  const moreSources = sources.filter((source) => source.more);
  const selectableSources = primarySources;

  /**
   * Arrow keys move the selection and the focus together, which is what a
   * radio group is expected to do — without it the role would be announced and
   * then not behave, which is worse than plain buttons. Selection wraps at both
   * ends; three tiles is short enough that stopping at the edges just reads as
   * the key having failed.
   */
  const moveSelection = (delta: number) => {
    if (selectableSources.length === 0) return;
    const current = selectableSources.findIndex((source) => source.id === selectedId);
    // Nothing picked yet: either arrow enters the row from the near end.
    const from = current === -1 ? (delta > 0 ? -1 : 0) : current;
    const next = (from + delta + selectableSources.length) % selectableSources.length;
    const target = selectableSources[next]!;
    onSelect(target.id);
    tiles.current.get(target.id)?.focus();
  };

  const shown = collapsed
    ? sources.filter((source) => source.id === selectedId)
    : numpad
      ? primarySources
      : sources;
  const dense = !numpad && sources.length > 8;
  const layoutDependency = JSON.stringify([collapsed, moreOpen, mode, shown.map((source) => [source.id, source.label, source.credentialMode, source.shortcut])]);
  const normalizedMoreQuery = moreQuery.trim().toLowerCase();
  const visibleMoreSources = moreSources.filter((source) => {
    if (!normalizedMoreQuery) return true;
    return `${source.label} ${source.description ?? ""} ${source.searchTerms ?? ""}`
      .toLowerCase()
      .includes(normalizedMoreQuery);
  });
  const moreGroups = [
    { id: "harness" as const, label: "Harnesses" },
    { id: "provider" as const, label: "Providers & Enterprise" },
  ].map((group) => ({
    ...group,
    sources: visibleMoreSources.filter((source) => (source.moreGroup ?? "harness") === group.id),
  }));
  useEffect(() => {
    if (!moreOpen) return;
    const id = window.setTimeout(() => moreSearchRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [moreOpen]);
  useEffect(() => {
    if (collapsed && moreOpen) {
      setMoreOpen(false);
      setMoreQuery("");
    }
  }, [collapsed, moreOpen]);
  useEffect(() => {
    if (!moreOpen) setMoreQuery("");
  }, [moreOpen]);

  const renderSourceTile = (source: ModelSource, index: number) => (
    <motion.div
      key={source.id}
      layout={animateLayout}
      layoutDependency={layoutDependency}
      transition={SOURCE_COLLAPSE_MOVE}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: SOURCE_COLLAPSE_MOVE }}
      exit={{ opacity: 0, transition: SOURCE_EXIT_FADE }}
      className={cn(
        "flex min-w-0",
        collapsed
          ? "w-(--sz-source-tile-two-up)"
          : numpad
            ? source.shortcut === 0 ? "col-start-2 w-full" : "w-full"
            : dense
              ? "w-[calc((100%-0.5rem)/2)] sm:w-[calc((100%-2rem)/5)]"
              : sources.length > 6
                ? "w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-2.25rem)/4)]"
                : sources.length > 4
                  ? "w-[calc((100%-0.75rem)/2)] sm:w-[calc((100%-1.5rem)/3)]"
                  : "flex-1",
      )}
    >
      <ModelSourceTile
        source={source}
        mode={source.credentialMode === undefined ? mode : source.credentialMode}
        selected={source.id === selectedId}
        onSelect={() => onSelect(source.id)}
        animateLayout={animateLayout}
        layoutDependency={layoutDependency}
        settling={settling}
        shortcut={!collapsed
          ? source.shortcut ?? (!numpad && keyboardNumbers && index < 9 ? index + 1 : undefined)
          : undefined}
        dense={dense}
        buttonRef={(node) => {
          if (node) tiles.current.set(source.id, node);
          else tiles.current.delete(source.id);
        }}
      />
    </motion.div>
  );

  const moreTile: ModelSource = {
    id: "__more",
    label: "More",
    icon: <Ellipsis className="size-6" />,
    shortcut: 0,
  };

  return (
    <>
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        numpad && "onboarding-numpad",
        !collapsed && numpad
          ? "grid w-full grid-cols-3 gap-2 sm:gap-3"
          : !collapsed && sources.length > 4
            ? "flex w-full flex-wrap justify-center"
            : "flex items-start gap-3",
        !collapsed && !numpad && sources.length > 4 && (dense ? "gap-2" : "gap-3"),
        collapsed && "justify-center",
      )}
      onKeyDown={(event) => {
        // Collapsed, the row is a statement rather than a choice; arrow keys
        // would move a selection that is no longer being asked for.
        if (collapsed) return;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          moveSelection(1);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          moveSelection(-1);
        }
      }}
    >
      {/*
        `popLayout` takes the leaving tile out of flow at once, so the survivor's
        `layout` animation targets its final centred position rather than
        chasing a gap that is still closing.

        The wrapper carries the width, not the tile: held at the width it had
        with two in the row, so the kept tile travels without also growing.
      */}
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map(renderSourceTile)}
        {!collapsed && numpad && moreSources.length > 0 ? (
          <motion.div
            key="__more_key"
            layout={animateLayout}
            layoutDependency={layoutDependency}
            transition={SOURCE_COLLAPSE_MOVE}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: SOURCE_COLLAPSE_MOVE }}
            exit={{ opacity: 0, transition: SOURCE_EXIT_FADE }}
            className="onboarding-numpad col-span-3 grid w-full grid-cols-3 gap-2 sm:gap-3"
          >
            <div className="col-start-2 flex min-w-0 w-full">
              <ModelSourceTile
                source={moreTile}
                mode={null}
                selected={moreOpen}
                onSelect={() => setMoreOpen(true)}
                animateLayout={animateLayout}
                layoutDependency={layoutDependency}
                settling={settling}
                shortcut={0}
                buttonRef={() => {}}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {!collapsed && numpad && moreSources.length > 0 ? (
        /* Kept in the DOM, hidden, so compact search and keyboard flows can
           reach secondary harnesses without opening the panel. */
        <div className="onboarding-numpad col-span-3 grid w-full grid-cols-3 gap-2 sm:gap-3" hidden>
          {moreSources.map(renderSourceTile)}
        </div>
      ) : null}
    </div>
    {moreOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-start justify-center bg-black/60 px-4 pt-[10vh]"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setMoreOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="More model sources"
              className="flex max-h-[min(640px,78vh)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  setMoreOpen(false);
                }
              }}
            >
              <div className="border-b border-border p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    ref={moreSearchRef}
                    type="search"
                    value={moreQuery}
                    onChange={(event) => setMoreQuery(event.target.value)}
                    placeholder="Search harnesses and providers…"
                    aria-label="Search model sources"
                    className="h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-ring/50 focus-visible:ring-(length:--rad-3)"
                  />
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {moreGroups.map((group) =>
                  group.sources.length > 0 ? (
                    <section key={group.id} className="mb-2 last:mb-0">
                      <h3 className="px-2 pb-1.5 pt-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                        {group.label}
                      </h3>
                      <div className="flex flex-col">
                        {group.sources.map((source) => (
                          <button
                            key={source.id}
                            type="button"
                            onClick={() => {
                              setMoreOpen(false);
                              onSelect(source.id);
                            }}
                            className="group flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left outline-none transition-colors duration-(--motion-duration-fast) hover:bg-accent focus-visible:bg-accent focus-visible:ring-ring/50 focus-visible:ring-(length:--rad-3)"
                          >
                            <span className="grid size-8 shrink-0 place-items-center">
                              {source.icon}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-foreground">{source.label}</span>
                              {source.description ? (
                                <span className="block truncate text-xs text-muted-foreground">{source.description}</span>
                              ) : null}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null,
                )}
                {visibleMoreSources.length === 0 ? (
                  <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                    No model sources match “{moreQuery.trim()}”.
                  </p>
                ) : null}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null}
  </>
  );
}
