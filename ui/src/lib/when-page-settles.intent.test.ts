// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { whenPageSettlesOnIntent } from "./when-page-settles";

let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.push(cb);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("requestIdleCallback", (cb: IdleRequestCallback) => Number(setTimeout(() => cb({
    didTimeout: false,
    timeRemaining: () => 50,
  } as IdleDeadline), 0)));
  vi.stubGlobal("cancelIdleCallback", (id: number) => clearTimeout(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function flushSettle() {
  for (let i = 0; i < 2; i += 1) {
    const batch = frames.splice(0);
    for (const cb of batch) cb(0);
  }
  await vi.advanceTimersByTimeAsync(0);
}

describe("whenPageSettlesOnIntent", () => {
  it("waits for settle when intent arrives first, then runs once", async () => {
    const start = vi.fn();
    const cancel = whenPageSettlesOnIntent(new QueryClient(), start, { events: ["keydown"] });
    window.dispatchEvent(new KeyboardEvent("keydown"));
    window.dispatchEvent(new KeyboardEvent("keydown"));
    expect(start).not.toHaveBeenCalled();

    await flushSettle();
    expect(start).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new KeyboardEvent("keydown"));
    expect(start).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("waits for intent after the page has settled", async () => {
    const start = vi.fn();
    const cancel = whenPageSettlesOnIntent(new QueryClient(), start, { events: ["keydown"] });
    await flushSettle();
    expect(start).not.toHaveBeenCalled();

    window.dispatchEvent(new KeyboardEvent("keydown"));
    expect(start).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent("keydown"));
    expect(start).toHaveBeenCalledTimes(1);
    cancel();
  });

  it("does not run after cancel", async () => {
    const start = vi.fn();
    const cancel = whenPageSettlesOnIntent(new QueryClient(), start, { events: ["keydown"] });
    cancel();
    await flushSettle();
    window.dispatchEvent(new KeyboardEvent("keydown"));
    expect(start).not.toHaveBeenCalled();
  });
});
