import { describe, expect, it } from "vitest";
import {
  cloudTenantServerCallHeaders,
  getCloudStackContext,
  isCloudManagedInstance,
  isCloudStagingInstance,
  type CloudInstanceEnv,
} from "../services/cloud-instance.js";

describe("isCloudManagedInstance", () => {
  it("unifies both prior signals without weakening either restrictive floor", () => {
    const cases: CloudInstanceEnv[] = [
      {},
      { FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "tenant-token" },
      { FRUCTA_MANAGED_CONFIG: "" },
      {
        FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "tenant-token",
        FRUCTA_MANAGED_CONFIG: "managed-document",
      },
    ];

    for (const env of cases) {
      const priorTokenFloor = Boolean(env.FRUCTA_CLOUD_TENANT_SERVER_TOKEN?.trim());
      const priorManagedConfigFloor = env.FRUCTA_MANAGED_CONFIG !== undefined;
      const canonicalFloor = isCloudManagedInstance(env);

      expect(canonicalFloor).toBe(priorTokenFloor || priorManagedConfigFloor);
      expect(canonicalFloor || !priorTokenFloor).toBe(true);
      expect(canonicalFloor || !priorManagedConfigFloor).toBe(true);
    }
  });

  it("does not treat a blank tenant token alone as a managed signal", () => {
    expect(isCloudManagedInstance({ FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "   " })).toBe(false);
  });
});

describe("cloudTenantServerCallHeaders", () => {
  it("presents the shared token and, when issued, this workspace's own credential", () => {
    expect(cloudTenantServerCallHeaders({})).toBeNull();
    expect(cloudTenantServerCallHeaders({ FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "shared" })).toEqual({
      authorization: "Bearer shared",
    });
    expect(cloudTenantServerCallHeaders({
      FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "shared",
      FRUCTA_CLOUD_TENANT_STACK_TOKEN: " own ",
    })).toEqual({ authorization: "Bearer shared", "x-fructa-cloud-tenant-stack-token": "own" });
    expect(cloudTenantServerCallHeaders({ FRUCTA_CLOUD_TENANT_STACK_TOKEN: "own" })).toEqual({
      authorization: "Bearer own",
      "x-fructa-cloud-tenant-stack-token": "own",
    });
  });

  it("treats a per-workspace credential alone as a managed Cloud signal", () => {
    expect(isCloudManagedInstance({ FRUCTA_CLOUD_TENANT_STACK_TOKEN: "own" })).toBe(true);
  });
});

describe("isCloudStagingInstance", () => {
  it("requires both a managed instance and a provisioner-owned staging hostname", () => {
    expect(isCloudStagingInstance({
      FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "tenant-token",
      FRUCTA_PRIMARY_HOST: " team.staging.fructa.app ",
    })).toBe(true);
    expect(isCloudStagingInstance({
      FRUCTA_MANAGED_CONFIG: "managed-document",
      FRUCTA_PRIMARY_HOST: "team.staging.fructa.app",
    })).toBe(true);
    expect(isCloudStagingInstance({ FRUCTA_PRIMARY_HOST: "team.staging.fructa.app" })).toBe(false);
  });

  it.each([undefined, "", "team.fructa.app", "localhost", "staging.example.com", "team.staging.fructa.app.evil.com"])(
    "keeps production restrictions with primary host %s",
    (primaryHost) => {
      expect(isCloudStagingInstance({
        FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "tenant-token",
        FRUCTA_PRIMARY_HOST: primaryHost,
        NODE_ENV: "development",
      })).toBe(false);
    },
  );
});

describe("getCloudStackContext", () => {
  it("returns null outside Fructa Cloud even when stray stack metadata exists", () => {
    expect(getCloudStackContext({ FRUCTA_STACK_SLUG: "stray-stack" })).toBeNull();
  });

  it("returns normalized provisioner metadata for cloud instances", () => {
    expect(getCloudStackContext({
      FRUCTA_CLOUD_TENANT_SERVER_TOKEN: "tenant-token",
      FRUCTA_CLOUD_STACK_ID: " stack-1 ",
      FRUCTA_STACK_SLUG: " acme ",
      FRUCTA_CLOUD_ACCOUNT_GROUP_ID: " account-group-1 ",
      FRUCTA_PRIMARY_HOST: " acme.fructa.app ",
      FRUCTA_CLOUD_API_ORIGIN: " https://app.fructa.app ",
    })).toEqual({
      stackId: "stack-1",
      stackSlug: "acme",
      accountGroupId: "account-group-1",
      primaryHost: "acme.fructa.app",
      cloudOrigin: "https://app.fructa.app",
    });
  });

  it("represents missing managed metadata explicitly without failing health checks", () => {
    expect(getCloudStackContext({ FRUCTA_MANAGED_CONFIG: "managed-document" })).toEqual({
      stackId: null,
      stackSlug: null,
      accountGroupId: null,
      primaryHost: null,
      cloudOrigin: null,
    });
  });
});
