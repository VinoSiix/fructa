export const KIMI_RUNTIME_VERSION = "2.3.3" as const;
export const KIMI_NODE_VERSION = "24.21.0" as const;
export const KIMI_DISTRIBUTION_LOCK_SHA256 = "257474608025ade9757dc819ae9cbf13e7129c8b0e055a36e2c1da19c329575e";
export const KIMI_NODE_DISTRIBUTIONS = Object.freeze({
  "darwin-arm64": Object.freeze({ archiveSha256: "bed7eea5325e1108f32ce5228ddd6a5f0f08a499ee42aa7442aea583702f6057", executableSha256: "e4b5a3af0e05c75de2eae013904145f40fe7fc2a6e6f17510128bf45cca4e79b", executableSize: 122129232 }),
  "linux-x64": Object.freeze({ archiveSha256: "6e1db87ef58b8819e5d5402eff1536491b18edd8eb7bee5ef7897876e88dc5ff", executableSha256: "7fde7b8afa198da66257f42ee2001d874c7355631e6d1579a5fb5ef1f246df4c", executableSize: 126595440 }),
});

export const KIMI_DISTRIBUTION_CLOSURE_SHA256 = Object.freeze({
  "darwin-arm64": "f1ef897b4cee8cb1a0ec812d54fab07a7ad1c78816536d54917cf3fa7eb5c818",
  "linux-x64": "078e37fde183dc1ffd4b721451f5d44d4288e3e800446bc8e97c0e4ccee22e92",
});
