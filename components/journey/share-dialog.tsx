"use client";
import { useEffect, useState } from "react";
import type { JourneyView } from "@/lib/services/journeys";
import { CopyField } from "../copy";
import { Dialog, api, useAction } from "../feedback";
import { Button } from "../ui";

export function ShareDialog({ view, onClose }: { view: JourneyView; onClose: () => void }) {
  const { run, busy } = useAction();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  return (
    <Dialog title="Share journey" onClose={onClose}>
      <p className="mb-5 text-sm text-soft">Anyone with a link can view it without an account. They can't change anything. Notes, people, vendors, documents and activity stay private.</p>
      <div className="divide-y divide-line border-y border-line">
        {([["plan", "Plan only", "Phases, tasks, deadlines and progress."], ["plan_and_budget", "Plan and budget totals", "The same, plus budget totals. Single expenses are not listed."]] as const).map(([type, title, note]) => {
          const link = view.share_links.find((l) => l.access_type === type);
          return (
            <div key={type} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-medium tracking-normal">{title}</h3><p className="text-sm text-soft">{note}</p></div>
                {link ? <Button kind="danger" disabled={busy} onClick={() => run(() => api("DELETE", `share/${link.id}`), "Link turned off")}>Turn off link</Button> : <Button disabled={busy} onClick={() => run(() => api("POST", `journeys/${view.journey.id}/share`, { access_type: type }), "Link created")}>Create link</Button>}
              </div>
              {link && <div className="mt-3"><CopyField label={`${title} link`} value={`${origin}/share/${link.token}`} /></div>}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-soft">Turning off a link stops it at once. Creating one again gives a new address.</p>
    </Dialog>
  );
}
