"use client";
import { api, useAction } from "./feedback";
import { Button } from "./ui";
export function SaveShare({ saved, shareId, token }: { saved: boolean; shareId: string; token: string }) {
  const { run, busy } = useAction();
  return saved ? <Button disabled={busy} onClick={() => run(() => api("DELETE", `shared/${shareId}`), "Removed from your workspace")}>Remove</Button>
    : <Button disabled={busy} onClick={() => run(() => api("POST", `shared/${token}`), "Kept under Shared with me")}>Keep in my workspace</Button>;
}
