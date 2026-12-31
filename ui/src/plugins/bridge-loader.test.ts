import * as React from "react";
import * as ReactDOM from "react-dom";
import { afterEach, describe, expect, it } from "vitest";
import {
  ensurePluginBridge,
  registerPluginBridgeHost,
  resetPluginBridgeHostForTests,
} from "./bridge-loader";

describe("bridge-loader", () => {
  afterEach(() => {
    delete globalThis.__fructaPluginBridge__;
    resetPluginBridgeHostForTests();
  });

  it("defers plugin bridge initialization until ensurePluginBridge is called", async () => {
    registerPluginBridgeHost(React, ReactDOM);
    expect(globalThis.__fructaPluginBridge__).toBeUndefined();

    await ensurePluginBridge();

    expect(globalThis.__fructaPluginBridge__).toBeDefined();
    expect(globalThis.__fructaPluginBridge__?.react).toBe(React);
    expect(globalThis.__fructaPluginBridge__?.reactDom).toBe(ReactDOM);
    expect(typeof globalThis.__fructaPluginBridge__?.sdkUi?.FileTree).toBe("function");
  });

  it("no-ops when no host modules are registered", async () => {
    await ensurePluginBridge();
    expect(globalThis.__fructaPluginBridge__).toBeUndefined();
  });

  it("deduplicates concurrent ensurePluginBridge calls", async () => {
    registerPluginBridgeHost(React, ReactDOM);
    await Promise.all([ensurePluginBridge(), ensurePluginBridge()]);
    expect(globalThis.__fructaPluginBridge__?.react).toBe(React);
  });
});
