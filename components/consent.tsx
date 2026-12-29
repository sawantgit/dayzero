"use client";
import { useState } from "react";
import { api } from "./feedback";
import { Button } from "./ui";
export function Consent({ params, cancelUrl }: { params: Record<string, string>; cancelUrl: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <div className="mt-7 flex gap-2">
        <Button kind="primary" disabled={busy} onClick={async () => { setBusy(true); try { location.assign((await api<{ redirect: string }>("POST", "oauth/approve", params)).redirect); } catch (e) { setError((e as Error).message); setBusy(false); } }}>{busy ? "Connecting…" : "Allow access"}</Button>
        <Button disabled={busy} onClick={() => location.assign(cancelUrl)}>Cancel</Button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-late">{error}</p>}
    </>
  );
}
