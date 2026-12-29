export const STAGES = [["idea", "Idea"], ["validating", "Validating"], ["setting_up", "Setting up"], ["ready", "Ready to launch"], ["open", "Open"]] as const;
/** "via Claude" for changes that came through a connection; nothing for changes made in the web app. */
export const via = (source: string) => (source === "web" ? "" : `via ${source.startsWith("Claude") ? "Claude" : source}`);
export const STATUS_LABEL: Record<string, string> = { active: "Active", paused: "Paused", completed: "Completed", archived: "Archived" };
