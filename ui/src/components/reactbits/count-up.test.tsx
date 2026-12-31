// @vitest-environment jsdom

// Pins the CountUp contract after pass 27 replaced motion/react with local
// primitives (cubic-bezier solver, IntersectionObserver hook, rAF tween).
// Everything is deterministic: requestAnimationFrame is a manually drained
// queue and performance.now is a spy, so no real-clock waits are involved.

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CountUp from "./count-up";

interface MockObserverRecord {
  callback: IntersectionObserverCallback;
  observed: Element[];
  disconnect: ReturnType<typeof vi.fn<() => void>>;
}

function installMockIntersectionObserver() {
  const records: MockObserverRecord[] = [];
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string;
    readonly scrollMargin = "0px";
    readonly thresholds: ReadonlyArray<number> = [];
    private readonly record: MockObserverRecord;

    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      this.rootMargin = options?.rootMargin ?? "0px";
      this.record = {
        callback,
        observed: [],
        disconnect: vi.fn<() => void>(),
      };
      records.push(this.record);
    }

    observe(target: Element) {
      this.record.observed.push(target);
    }

    unobserve() {}

    disconnect() {
      this.record.disconnect();
    }

    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

  const trigger = (record: MockObserverRecord, isIntersecting: boolean) => {
    act(() => {
      record.callback(
        record.observed.map(
          (target) => ({ isIntersecting, target }) as IntersectionObserverEntry,
        ),
        {} as IntersectionObserver,
      );
    });
  };

  return { records, trigger };
}

function installReducedMotion(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList)),
  );
}

describe("CountUp animation contract", () => {
  let container: HTMLDivElement;
  let root: Root | null;
  let now = 1000;
  let rafQueue: Array<{ id: number; cb: FrameRequestCallback }>;
  let nextRafId = 0;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    now = 1000;
    rafQueue = [];
    nextRafId = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    // Manual rAF queue: frames only run when the test drains them, and
    // cancelAnimationFrame is a no-op so cleanup tests must prove the
    // stopped-flag guard rather than a removed callback.
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      nextRafId += 1;
      rafQueue.push({ id: nextRafId, cb });
      return nextRafId;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    const current = root;
    if (current) act(() => current.unmount());
    root = null;
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function render(element: ReactElement) {
    act(() => {
      root!.render(element);
    });
  }

  /** Advance the fake clock in ~16ms frames, draining queued rAF callbacks. */
  function advance(ms: number, stepMs = 16) {
    const target = now + ms;
    while (now < target) {
      now = Math.min(now + stepMs, target);
      const due = rafQueue.splice(0, rafQueue.length);
      act(() => {
        for (const { cb } of due) cb(now);
      });
    }
  }

  /** Drain whatever frames are queued right now, stepping the clock (may be empty). */
  function drainQueuedFrames(stepMs = 16) {
    const due = rafQueue.splice(0, rafQueue.length);
    act(() => {
      for (const { cb } of due) {
        now += stepMs;
        cb(now);
      }
    });
  }

  function shownNumber() {
    return Number(container.textContent?.replace(/[^0-9.-]/g, "") || "");
  }

  it("counts from `from` to `to` on the load trigger with a front-loaded ease and exact completion", () => {
    const onStart = vi.fn();
    const onEnd = vi.fn();
    render(
      <CountUp
        to={1234}
        from={0}
        separator=","
        prefix="$"
        duration={1}
        trigger="load"
        onStart={onStart}
        onEnd={onEnd}
      />,
    );

    expect(container.textContent).toBe("$0");
    expect(rafQueue.length).toBeGreaterThan(0);

    // Half of a 1s duration: cubic-bezier(0.33, 1, 0.68, 1) is front-loaded,
    // so the value must be well past the linear midpoint but not done.
    advance(500);
    const midway = shownNumber();
    expect(midway).toBeGreaterThan(1234 * 0.6);
    expect(midway).toBeLessThan(1234);

    advance(600);
    expect(container.textContent).toBe("$1,234");
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(rafQueue.length).toBe(0);
  });

  it("holds the start value until the delay elapses", () => {
    render(
      <CountUp to={100} from={0} delay={0.5} duration={1} trigger="load" />,
    );

    advance(400);
    expect(container.textContent).toBe("0");

    // 400ms into the 1s duration (delay absorbed): mid-tween, still moving.
    advance(500);
    const midway = shownNumber();
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(100);

    advance(700);
    expect(container.textContent).toBe("100");
  });

  it("waits for intersection with the view trigger, animates once, and disconnects the observer", () => {
    const { records, trigger } = installMockIntersectionObserver();
    render(<CountUp to={50} from={0} duration={1} />);

    // Not intersecting yet: no tween is ever queued.
    advance(2000);
    expect(container.textContent).toBe("0");
    expect(rafQueue.length).toBe(0);

    trigger(records[0]!, true);
    expect(records[0]!.disconnect).toHaveBeenCalledTimes(1); // once: true

    advance(1200);
    expect(container.textContent).toBe("50");
  });

  it("never animates when IntersectionObserver is unavailable", () => {
    // jsdom default: no IntersectionObserver global. The view trigger must
    // degrade to the static start value instead of throwing or spinning.
    render(<CountUp to={50} from={0} duration={1} />);

    advance(2000);
    expect(container.textContent).toBe("0");
    expect(rafQueue.length).toBe(0);
  });

  it("jumps straight to the final value under prefers-reduced-motion", () => {
    installReducedMotion(true);
    const onEnd = vi.fn();
    render(
      <CountUp to={777} from={0} duration={5} trigger="load" onEnd={onEnd} />,
    );

    // No frames needed: finish() runs inside the effect.
    expect(container.textContent).toBe("777");
    expect(rafQueue.length).toBe(0);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("counts down when direction=down (starts at `to`, ends at `from`)", () => {
    render(
      <CountUp to={80} from={20} direction="down" duration={1} trigger="load" />,
    );

    expect(container.textContent).toBe("80");
    advance(500);
    const midway = shownNumber();
    expect(midway).toBeLessThan(80);
    expect(midway).toBeGreaterThan(20);
    advance(600);
    expect(container.textContent).toBe("20");
  });

  it("replays from the start value on hover when replayOnHover is set", () => {
    const onStart = vi.fn();
    const onEnd = vi.fn();
    render(
      <CountUp
        to={100}
        from={0}
        duration={1}
        trigger="load"
        replayOnHover
        onStart={onStart}
        onEnd={onEnd}
      />,
    );

    advance(1200);
    expect(container.textContent).toBe("100");
    expect(onStart).toHaveBeenCalledTimes(1);

    const surface = container.firstElementChild as HTMLElement;
    act(() => {
      surface.dispatchEvent(
        new MouseEvent("pointerover", {
          bubbles: true,
          relatedTarget: document.body,
        }),
      );
    });

    advance(400);
    const replayMidway = shownNumber();
    expect(replayMidway).toBeGreaterThan(0);
    expect(replayMidway).toBeLessThan(100);

    advance(800);
    expect(container.textContent).toBe("100");
    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onEnd).toHaveBeenCalledTimes(2);
  });

  it("keeps the screen-reader value stable and completes in roll mode", () => {
    const onEnd = vi.fn();
    render(
      <CountUp
        to={42}
        from={7}
        mode="roll"
        duration={1}
        trigger="load"
        onEnd={onEnd}
      />,
    );

    const srOnly = container.querySelector(".sr-only");
    expect(srOnly?.textContent).toBe("42");

    advance(1200);
    expect(srOnly?.textContent).toBe("42");
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("stops the tween on unmount so no post-unmount callback fires", () => {
    const onEnd = vi.fn();
    render(
      <CountUp to={100} from={0} duration={2} trigger="load" onEnd={onEnd} />,
    );

    advance(500);
    expect(onEnd).not.toHaveBeenCalled();
    // Hold the rendered span: unmount detaches it from the container, but
    // textRef still points at it, so an unguarded tick would write into it.
    const span = container.firstElementChild as HTMLElement;
    const textAtUnmount = span.textContent;
    act(() => root!.unmount());
    root = null;

    // cancelAnimationFrame is a no-op in this harness, so the queued frame
    // still fires after unmount. A stopped tween must not reschedule: the
    // mid-tween drain leaves the queue empty (an unguarded tick would queue
    // the next frame here).
    drainQueuedFrames();
    expect(rafQueue.length).toBe(0);

    // Step the clock past the remaining duration so an unguarded tick would
    // complete the tween and call onEnd; the stopped-flag guard must swallow
    // the frame instead.
    now += 2100;
    drainQueuedFrames();
    expect(onEnd).not.toHaveBeenCalled();
    expect(span.textContent).toBe(textAtUnmount);
  });

  it("does not start when startWhen=false", () => {
    render(
      <CountUp to={100} from={0} duration={1} trigger="load" startWhen={false} />,
    );

    advance(2000);
    expect(container.textContent).toBe("0");
    expect(rafQueue.length).toBe(0);
  });

  it("formats decimals and compact units exactly", () => {
    render(<CountUp to={12.5} from={0} decimals={2} duration={1} trigger="load" />);
    expect(container.textContent).toBe("0.00");
    advance(1200);
    expect(container.textContent).toBe("12.50");

    act(() => root!.unmount());
    root = createRoot(container);

    render(
      <CountUp to={1500000} from={0} format="compact" duration={1} trigger="load" />,
    );
    expect(container.textContent).toBe("0");
    advance(1200);
    expect(container.textContent).toBe("1.5M");
  });
});