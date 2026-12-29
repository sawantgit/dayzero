export type Prefs = {
  theme: "system" | "light" | "dark"; density: "comfortable" | "compact"; sidebar: "open" | "collapsed";
  completed: "show" | "hide"; checklist: boolean; focus: boolean;
  notify_overdue: boolean; notify_soon: boolean; notify_changes: boolean;
};
export const DEFAULTS: Prefs = { theme: "system", density: "comfortable", sidebar: "open", completed: "show", checklist: false, focus: false, notify_overdue: true, notify_soon: true, notify_changes: true };
export const KEY = "dz_prefs";
/** Runs before the first paint, so the page never flashes in the wrong theme or with the wrong sidebar. */
export const BOOT = `(function(){var p={};try{p=JSON.parse(localStorage.getItem("${KEY}")||"{}")}catch(e){}var d=document.documentElement.dataset;d.theme=p.theme==="dark"||(p.theme!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light";d.density=p.density||"comfortable";d.sidebar=p.sidebar||"open"})()`;
