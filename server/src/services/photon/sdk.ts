import type * as PhotonSdkModule from "@photon-ai/advanced-imessage";
import { lazyEsmSync } from "../lazy-esm.js";

/** Load the Photon iMessage SDK on first use so it stays out of server startup. */
export const loadPhotonSdk = lazyEsmSync<typeof PhotonSdkModule>("@photon-ai/advanced-imessage");
