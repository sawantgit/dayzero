"use client";
import { useSyncExternalStore } from "react";
import { DEFAULTS, KEY, type Prefs } from "@/lib/prefs";

/** View preferences live in this browser. They never touch the plan, so they need no server. */
let current: Prefs = DEFAULTS, loaded = false;
const listeners = new Set<() => void>();

function read(): Prefs {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>) }; } catch { return DEFAULTS; }
}
export const darkNow = (p: Prefs) => p.theme === "dark" || (p.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
function apply(p: Prefs) {
  const d = document.documentElement.dataset;
  d.theme = darkNow(p) ? "dark" : "light"; d.density = p.density; d.sidebar = p.sidebar;
}
function changed(next: Prefs) { current = next; apply(next); listeners.forEach((l) => l()); }

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  const next = { ...get(), [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private browsing: applies until the tab closes */ }
  changed(next);
}
function get() { if (!loaded && typeof window !== "undefined") { current = read(); loaded = true; } return current; }
function subscribe(l: () => void) {
  listeners.add(l);
  const other = (e: StorageEvent) => { if (e.key === KEY) changed(read()); };
  const system = matchMedia("(prefers-color-scheme: dark)"), follow = () => changed({ ...get() });
  addEventListener("storage", other); system.addEventListener("change", follow);
  return () => { listeners.delete(l); removeEventListener("storage", other); system.removeEventListener("change", follow); };
}
export const usePrefs = () => useSyncExternalStore(subscribe, get, () => DEFAULTS);
export const toggleTheme = () => setPref("theme", darkNow(get()) ? "light" : "dark");
