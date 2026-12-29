/** The only thing recorded about where a visitor is: the section, never the full address (share links are secret). */
export const PAGES = ["Home", "Log in", "Sign up", "Reset password", "Demo", "Workspace", "Shared plan", "Connect Claude", "Privacy", "Other"] as const;
export type PageName = (typeof PAGES)[number];
const BY_SEGMENT: Record<string, PageName> = {
  "": "Home", login: "Log in", register: "Sign up", forgot: "Reset password", demo: "Demo", share: "Shared plan", connect: "Connect Claude", oauth: "Connect Claude", privacy: "Privacy",
  overview: "Workspace", journeys: "Workspace", documents: "Workspace", settings: "Workspace", shared: "Workspace", templates: "Workspace", onboarding: "Workspace",
};
export const pageName = (path: string): PageName => BY_SEGMENT[path.split("/")[1] ?? ""] ?? "Other";
