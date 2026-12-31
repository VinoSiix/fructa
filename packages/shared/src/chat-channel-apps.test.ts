import { describe, expect, it } from "vitest";
import { APP_STORE_DEFINITIONS } from "./app-definitions.js";
import { CHAT_CHANNEL_APP_DEFINITIONS } from "./chat-channel-apps.js";

describe("chat channel app definitions", () => {
  it("contains exactly the store definitions that declare a chat-channel method", () => {
    const expected = APP_STORE_DEFINITIONS.filter((app) =>
      app.methods.some((method) => method.purpose === "channel" && method.provider),
    );
    expect(CHAT_CHANNEL_APP_DEFINITIONS.map((app) => app.slug)).toEqual(expected.map((app) => app.slug));
    expect(CHAT_CHANNEL_APP_DEFINITIONS).toEqual(expected);
  });
});
