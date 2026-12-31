import type { LinuxProcessStartOptions } from "@fructa/fructa-runner";

export type { LinuxProcessStartOptions };

type LinuxProcessStartModule = Pick<
  typeof import("@fructa/fructa-runner"),
  "readLinuxProcessStartedAt"
>;
const sourceUrl = new URL(
  "../../../../../packages/fructa-runner/src/live/linux-process-start.ts",
  import.meta.url,
);
const linuxProcessStart = (await import(sourceUrl.href)) as LinuxProcessStartModule;

export const readLinuxProcessStartedAt = linuxProcessStart.readLinuxProcessStartedAt;
