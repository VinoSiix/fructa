import { describe, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";
import {
  getOrCreateFructaReactRoot,
  type FructaReactRootHost,
} from "./react-root";

describe("getOrCreateFructaReactRoot", () => {
  it("reuses the existing root when the entry module runs again", () => {
    const host: FructaReactRootHost = {};
    const container = {} as Parameters<typeof getOrCreateFructaReactRoot>[1];
    const root = { render: vi.fn(), unmount: vi.fn() } as unknown as Root;
    const createRoot = vi.fn(() => root);

    expect(getOrCreateFructaReactRoot(host, container, createRoot)).toBe(root);
    expect(getOrCreateFructaReactRoot(host, container, createRoot)).toBe(root);
    expect(createRoot).toHaveBeenCalledTimes(1);
    expect(createRoot).toHaveBeenCalledWith(container);
  });
});
