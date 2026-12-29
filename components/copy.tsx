"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useFeedback } from "./feedback";
import { Button } from "./ui";
export function CopyField({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false), { toast } = useFeedback();
  return (
    <div className="flex gap-2">
      <input readOnly aria-label={label} value={value} onFocus={(e) => e.currentTarget.select()} className="field min-w-0 flex-1" />
      <Button onClick={async (e) => {
        const field = e.currentTarget.previousElementSibling as HTMLInputElement | null;
        try { await navigator.clipboard.writeText(value); } catch { field?.select(); toast("Copying is blocked in this browser. The text is selected, so copy it yourself.", "warning"); return; }
        setDone(true); toast(/link/i.test(label) ? "Link copied" : "Copied"); setTimeout(() => setDone(false), 1800);
      }}>{done ? <Check size={15} strokeWidth={3} aria-hidden className="animate-pop text-done-fill" /> : <Copy size={15} aria-hidden />}{done ? "Copied" : "Copy"}</Button>
    </div>
  );
}
