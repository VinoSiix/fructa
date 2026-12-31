/**
 * Candidate closure pins from the isolated npm lock and official Node 24.21.0.
 * The non-Node graph is identical across targets, including platform resources.
 * Pi 1.7.0's lock has no os/cpu-specific packages, so the darwin pins are the
 * linux-x64 closure with each target's pinned Node executable (method checked
 * by reproducing all three Pi 1.0.0 pins).
 * Native platform execution and paid qualification remain separately required.
 * Changing any package, helper, extension or bootstrap requires regenerating all
 * three pins. Never accept a digest supplied only by an installed manifest.
 */
export const PI_DISTRIBUTION_CLOSURE_SHA256 = Object.freeze({
  "darwin-arm64": "b822c6b01df6a2958a3c6e4d5e05e4e2cebd9bdce7bc2b6c4af543c671fe0009",
  "darwin-x64": "5bda93925858910e1968e4280c5738f9c04164498cb7b2b82329fd810a045e91",
  "linux-x64": "51c369f18ea0b05292bbc0b86e9b7c1e0582a21cd433bb49b13738d8ddcdb0be",
});
