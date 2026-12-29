"use client";
import { useState } from "react";
import { Button } from "./ui";
export function CopyField({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly aria-label={label} value={value} onFocus={(e) => e.currentTarget.select()} className="field min-w-0 flex-1" />
      <Button onClick={async (e) => {
        try { await navigator.clipboard.writeText(value); } catch { (e.currentTarget.previousElementSibling as HTMLInputElement).select(); return; }
        setDone(true); setTimeout(() => setDone(false), 1800);
      }}>{done ? "Copied" : "Copy"}</Button>
    </div>
  );
}
