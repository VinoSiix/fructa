/**
 * Web Storage keys that describe this device, not an account: display
 * preferences, consent, a sign-in in progress and cross-tab coordination.
 * Sign-out and an account switch keep them and clear every other key
 * (`account-browser-data.ts`).
 *
 * Each owner module reads its key from here instead of writing the literal,
 * so a rename here is a rename everywhere. A key that is not listed is treated
 * as account data. Keys ending in a separator are prefixes.
 */
export const DEVICE_STORAGE_KEYS = {
  // Kept across sign-in so an invite opened while signed out can be accepted.
  pendingInviteToken: "fructa:pending-invite-token",
  cloudSignInAttempt: "fructa.cloud-sign-in-attempt",
  chunkLoadReloadAt: "fructa:chunk-load-reload-at",
  chunkLoadReloadAttempts: "fructa:chunk-load-reload-attempts",
  sharedPollPrefix: "fructa:shared-poll:",
  legacyUi: "fructa.legacy-ui",
  theme: "fructa.theme",
  analyticsConsent: "fructa.analyticsConsent",
  // This browser's sign-in to a local board as the operator of this computer.
  localOperatorToken: "fructa.localOperatorToken",
  sidebarWidth: "fructa.sidebar.width",
  coordinatorSidebarWidth: "fructa.coordinator.sidebar-width",
  panelVisible: "fructa:panel-visible",
  skillFolderRailWidth: "fructa.skills.folderRail.width",
  recordDetailDrawerWidth: "fructa.records.detailDrawer.width",
  artifactsLayout: "fructa.artifacts.layout",
  skillStudioPaneSizes: "skillStudio.paneSizes",
  taskDetailPropertiesPaneWidth: "taskChatRedesign.taskDetailPropertiesPaneWidth",
  designSandbox: "fructa.design-proposals.sandbox",
  designSandboxSidebarWidth: "fructa.design-proposals.sandbox.sidebar-width",
  designSidebarWidth: "fructa.design-proposal.sidebar-width",
  designPropertiesPaneWidth: "fructa.design-proposal.properties-pane-width",
  outageSimulator: "fructaSimulateOutage",
  selectionDebug: "fructaDebugSelection",
} as const;
