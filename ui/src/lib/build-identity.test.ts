import { describe, expect, it } from "vitest";
import { resolveLoadedBundleBuildId } from "./build-identity";

describe("resolveLoadedBundleBuildId", () => {
  it("reads the chunk identity from production asset URLs", () => {
    expect(resolveLoadedBundleBuildId("https://app.example.com/assets/index-c_lkROc9.js")).toBe("index-c_lkROc9");
    expect(resolveLoadedBundleBuildId("/assets/ActiveAgentsPanel-AHYiprjX.js")).toBe("ActiveAgentsPanel-AHYiprjX");
    expect(resolveLoadedBundleBuildId("https://app.example.com/assets/radio-card-s8GQMP_a.js?v=2")).toBe("radio-card-s8GQMP_a");
  });

  it("leaves source-path URLs (dev server, tests) unstamped", () => {
    expect(resolveLoadedBundleBuildId("http://localhost:5173/src/main.tsx")).toBeNull();
    expect(resolveLoadedBundleBuildId("file:///repo/ui/src/lib/sentry.ts")).toBeNull();
    expect(resolveLoadedBundleBuildId("/src/lib/browser-tracing/sdk.ts")).toBeNull();
  });

  it("does not stamp non-chunk asset paths or short trailing segments", () => {
    expect(resolveLoadedBundleBuildId("/assets/logo.svg")).toBeNull();
    expect(resolveLoadedBundleBuildId("/assets/index.css")).toBeNull();
    expect(resolveLoadedBundleBuildId("/assets/short-abc.js")).toBeNull();
  });
});