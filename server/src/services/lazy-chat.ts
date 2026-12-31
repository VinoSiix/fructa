import type * as ChatSdkModule from "chat";
import { lazyEsmSync } from "./lazy-esm.js";

/**
 * Load the `chat` SDK (and its Markdown parser graph) on first value use so it
 * stays out of server startup. Type-only imports need no runtime load.
 */
export const loadChatSdk = lazyEsmSync<typeof ChatSdkModule>("chat");
