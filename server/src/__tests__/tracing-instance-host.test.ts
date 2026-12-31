import { describe, expect, it } from "vitest";
import { tracingInstanceHost } from "../tracing-instance-host.js";

function env(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv;
}

describe("tracingInstanceHost", () => {
  it("returns nothing unless the opt-in flag is exactly true", () => {
    const publicUrl = "https://fructa.example.test";
    expect(tracingInstanceHost(env({ FRUCTA_PUBLIC_URL: publicUrl }))).toBeUndefined();
    expect(tracingInstanceHost(env({ FRUCTA_TRACING_INSTANCE_HOST: "1", FRUCTA_PUBLIC_URL: publicUrl }))).toBeUndefined();
    expect(tracingInstanceHost(env({ FRUCTA_TRACING_INSTANCE_HOST: "TRUE", FRUCTA_PUBLIC_URL: publicUrl }))).toBeUndefined();
    expect(tracingInstanceHost(env({ FRUCTA_TRACING_INSTANCE_HOST: "true", FRUCTA_PUBLIC_URL: "" }))).toBeUndefined();
    expect(tracingInstanceHost(env({ FRUCTA_TRACING_INSTANCE_HOST: "true" }))).toBeUndefined();
  });

  it("returns the hostname of http and https public URLs only", () => {
    const host = (url: string) => tracingInstanceHost(env({ FRUCTA_TRACING_INSTANCE_HOST: "true", FRUCTA_PUBLIC_URL: url }));
    expect(host("https://fructa.example.test")).toBe("fructa.example.test");
    expect(host("http://localhost:3100/base?x=1")).toBe("localhost");
    expect(host("HTTPS://User:Pw@Tenant.Example.Test:8443/")).toBe("tenant.example.test");
    expect(host("ftp://files.example.test")).toBeUndefined();
    expect(host("not a url")).toBeUndefined();
  });

  it("recomputes when the public URL changes and keeps the flag check live", () => {
    const values: Record<string, string | undefined> = {
      FRUCTA_TRACING_INSTANCE_HOST: "true",
      FRUCTA_PUBLIC_URL: "https://first.example.test",
    };
    const live = env(values);
    expect(tracingInstanceHost(live)).toBe("first.example.test");
    expect(tracingInstanceHost(live)).toBe("first.example.test");
    values.FRUCTA_PUBLIC_URL = "https://second.example.test";
    expect(tracingInstanceHost(live)).toBe("second.example.test");
    values.FRUCTA_PUBLIC_URL = "mailto:ops@example.test";
    expect(tracingInstanceHost(live)).toBeUndefined();
    values.FRUCTA_PUBLIC_URL = "https://second.example.test";
    expect(tracingInstanceHost(live)).toBe("second.example.test");
    values.FRUCTA_TRACING_INSTANCE_HOST = "false";
    expect(tracingInstanceHost(live)).toBeUndefined();
  });
});
