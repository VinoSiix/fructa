import { createRoot, type Root } from "react-dom/client";

export interface FructaReactRootHost {
  __fructaReactRoot?: Root;
}

type CreateRoot = (container: Parameters<typeof createRoot>[0]) => Root;

/**
 * Keep one React root per browser window even if Vite evaluates the entry
 * module more than once during a development reload.
 */
export function getOrCreateFructaReactRoot(
  host: object,
  container: Parameters<typeof createRoot>[0],
  create: CreateRoot = createRoot,
): Root {
  const rootHost = host as FructaReactRootHost;
  if (rootHost.__fructaReactRoot) return rootHost.__fructaReactRoot;

  const root = create(container);
  rootHost.__fructaReactRoot = root;
  return root;
}
