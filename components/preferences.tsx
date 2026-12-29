"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { setPref, usePrefs } from "./prefs";
import { Segmented, Switch } from "./ui";

const LINE = "w-full py-3.5";
export function AppearanceForm() {
  const p = usePrefs();
  return (
    <div className="divide-y divide-line">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 text-sm"><span className="font-medium">Theme</span><Segmented label="Theme" value={p.theme} onChange={(v) => setPref("theme", v)} options={[["light", <><Sun size={15} key="i" aria-hidden />Light</>], ["dark", <><Moon size={15} key="i" aria-hidden />Dark</>], ["system", <><Monitor size={15} key="i" aria-hidden />System</>]]} /></div>
      <Switch className={LINE} label="Compact rows" note="Fits more tasks and documents on the screen." checked={p.density === "compact"} onChange={(on) => setPref("density", on ? "compact" : "comfortable")} />
      <Switch className={LINE} label="Collapse the sidebar" note="Shows icons only on larger screens." checked={p.sidebar === "collapsed"} onChange={(on) => setPref("sidebar", on ? "collapsed" : "open")} />
      <Switch className={LINE} label="Show completed tasks" checked={p.completed === "show"} onChange={(on) => setPref("completed", on ? "show" : "hide")} />
      <Switch className={LINE} label="Checklist view" note="Opens execution plans as a plain list to tick off." checked={p.checklist} onChange={(on) => setPref("checklist", on)} />
      <Switch className={LINE} label="Open journeys in focus mode" note="One task at a time, without the navigation." checked={p.focus} onChange={(on) => setPref("focus", on)} />
    </div>
  );
}
export function NotificationForm() {
  const p = usePrefs();
  return (
    <div className="divide-y divide-line">
      <Switch className="w-full pb-3.5" label="Overdue tasks" checked={p.notify_overdue} onChange={(on) => setPref("notify_overdue", on)} />
      <Switch className={LINE} label="Tasks due within three days" checked={p.notify_soon} onChange={(on) => setPref("notify_soon", on)} />
      <Switch className={LINE} label="Changes made by Claude" note="Or by another app you connected." checked={p.notify_changes} onChange={(on) => setPref("notify_changes", on)} />
    </div>
  );
}
