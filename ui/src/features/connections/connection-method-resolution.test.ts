import { describe, expect, it } from "vitest";
import {
  connectionMethodUsesManagedConnector,
  getConnectableAppDefinition,
} from "@fructa/shared";
import {
  recommendedManagedConnectorMethod,
  resolveInitialConnectionMethod,
} from "./connection-method-resolution";

const definition = getConnectableAppDefinition("asana")!;
const managedMethod = definition.methods.find((method) => connectionMethodUsesManagedConnector(method))!;
const localMethods = definition.methods.filter((method) => !connectionMethodUsesManagedConnector(method));

function resolve(overrides: Partial<Parameters<typeof resolveInitialConnectionMethod>[0]> = {}) {
  return resolveInitialConnectionMethod({
    methods: localMethods,
    requestedDefinitionUsesManagedConnector: true,
    requestedEntryAdvertisesManagedConnector: false,
    managedConnectorUsable: false,
    fullRequestedDefinition: definition,
    ...overrides,
  });
}

describe("resolveInitialConnectionMethod", () => {
  it("falls back to the local method on a self-hosted, un-enrolled instance", () => {
    const method = resolve();
    expect(method).not.toBeNull();
    expect(method?.key).not.toBe(managedMethod.key);
    expect(method?.key).toBe(localMethods[0]!.key);
  });

  it("recommends the managed connector once the instance can use it", () => {
    const method = resolve({ managedConnectorUsable: true });
    expect(method?.key).toBe(recommendedManagedConnectorMethod(definition)?.key);
    expect(method?.key).toBe(managedMethod.key);
  });

  it("honors an explicit requested method key over the managed recommendation", () => {
    const method = resolve({ managedConnectorUsable: true, requestedMethodKey: localMethods[0]!.key });
    expect(method?.key).toBe(localMethods[0]!.key);
  });
});