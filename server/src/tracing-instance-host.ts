let cachedPublicUrl: string | undefined;
let cachedHost: string | undefined;

export function tracingInstanceHost(env: NodeJS.ProcessEnv): string | undefined {
  if (env.FRUCTA_TRACING_INSTANCE_HOST !== "true") return;
  const publicUrl = env.FRUCTA_PUBLIC_URL;
  if (!publicUrl) return;
  if (publicUrl !== cachedPublicUrl) {
    const url = URL.parse(publicUrl);
    cachedHost = url?.protocol === "https:" || url?.protocol === "http:" ? url.hostname : undefined;
    cachedPublicUrl = publicUrl;
  }
  return cachedHost;
}
