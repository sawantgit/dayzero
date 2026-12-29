"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, api, formText, useAction, useFeedback } from "./feedback";
import { Button, Field, Input } from "./ui";

export function AccountControls({ id, name, email, paused }: { id: string; name: string; email: string | null; paused: boolean }) {
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const act = async (path: string, done: string, ask?: Parameters<typeof confirm>[0]) => { if (!ask || (await confirm(ask))) await run(() => api("POST", `admin/accounts/${id}/${path}`), done); };
  const remove = async (body: object) => { if (await run(() => api("DELETE", `admin/accounts/${id}`, body), "Account deleted")) router.push("/admin/accounts"); };
  const ROW = "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4";
  return (
    <div className="divide-y divide-line border-y border-line text-sm">
      <div className={ROW}><p className="max-w-[52ch]"><span className="font-medium">Sign out everywhere</span><span className="block text-soft">Ends every browser login. {email ? "They can log in again with their password." : "A demo can't be opened again after this."}</span></p>
        <Button disabled={busy} onClick={() => act("sign-out", "Signed out everywhere")}>Sign out</Button></div>
      <div className={ROW}><p className="max-w-[52ch]"><span className="font-medium">{paused ? "Restore account" : "Pause account"}</span><span className="block text-soft">{paused ? "Lets them log in again. Their plans, links and Claude connection come back." : "Blocks login, share links and Claude. Nothing is deleted and you can undo it."}</span></p>
        {paused ? <Button disabled={busy} onClick={() => act("restore", "Account restored")}>Restore</Button>
          : <Button disabled={busy} onClick={() => act("pause", "Account paused", { title: `Pause ${name}?`, body: "They will be signed out and can't log in until you restore the account.", action: "Pause account" })}>Pause</Button>}</div>
      <div className={ROW}><p className="max-w-[52ch]"><span className="font-medium">Delete account</span><span className="block text-soft">Removes the account with all its plans and documents. This can&apos;t be undone.</span></p>
        <Button kind="danger" disabled={busy} onClick={async () => { if (email) setDeleting(true); else if (await confirm({ title: `Delete ${name}?`, body: "The demo closes at once and everything in it is deleted.", action: "Delete demo", danger: true })) await remove({}); }}>Delete</Button></div>
      {deleting && <Dialog narrow title={`Delete ${name}?`} onClose={() => setDeleting(false)}>
        <form onSubmit={async (e) => { e.preventDefault(); await remove({ email: formText(new FormData(e.currentTarget), "email") }); }}>
          <p className="mb-4 text-soft">Every journey, task and document in this account will be gone for good. To confirm, type <span className="font-medium wrap-anywhere text-ink">{email}</span>.</p>
          <Field label="Account's email"><Input name="email" type="email" autoComplete="off" required /></Field>
          <div className="mt-6 flex justify-end gap-2"><Button onClick={() => setDeleting(false)}>Cancel</Button><Button type="submit" kind="danger" disabled={busy}>Delete account</Button></div>
        </form></Dialog>}
    </div>
  );
}
