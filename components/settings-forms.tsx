"use client";
import { useState } from "react";
import { CopyField } from "./copy";
import { api, formText, useAction, useFeedback } from "./feedback";
import { Button, Field, Input } from "./ui";
import { Ago } from "./ago";

export function ProfileForm({ name, email, timezone, workspace, zones }: { name: string; email: string; timezone: string; workspace: string; zones: string[] }) {
  const { run, busy } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => api("PATCH", "me", { name: formText(f, "name"), workspace_name: formText(f, "workspace"), timezone: formText(f, "timezone") }), "Profile saved"); }}>
      <Field label="Name"><Input name="name" required maxLength={80} defaultValue={name} /></Field>
      <Field label="Email"><Input value={email} readOnly disabled /></Field>
      <Field label="Workspace name"><Input name="workspace" required maxLength={80} defaultValue={workspace} /></Field>
      <Field label="Time zone" hint="Decides when a deadline counts as overdue."><select name="timezone" defaultValue={timezone} className="field">{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
      <Button type="submit" kind="primary" disabled={busy}>Save profile</Button>
    </form>
  );
}
export function PasswordForm() {
  const { run, busy } = useAction();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el); if (await run(() => api("POST", "me/password", { current_password: String(f.get("current")), new_password: String(f.get("next")) }), "Password changed. Other devices are signed out.")) el.reset(); }}>
      <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 10 characters."><Input name="next" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Button type="submit" disabled={busy}>Change password</Button>
    </form>
  );
}
type Conn = { client_id: string; name: string; connected_at: Date };
type Tok = { id: string; name: string; hint: string; last_used_at: Date | null };
export function Connections({ connections, tokens }: { connections: Conn[]; tokens: Tok[] }) {
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const [fresh, setFresh] = useState("");
  return (
    <>
      <h3 className="mb-2 text-sm font-medium tracking-normal">Connected apps</h3>
      {connections.length ? <ul className="divide-y divide-line border-y border-line">{connections.map((c) => (
        <li key={c.client_id} className="flex items-center justify-between gap-4 py-3 text-sm"><span>{c.name}<span className="block text-xs text-soft">Connected <Ago date={c.connected_at} /></span></span>
          <Button kind="danger" disabled={busy} onClick={async () => { if (await confirm({ title: `Disconnect ${c.name}?`, body: "It loses access to your journeys straight away. Your journeys stay as they are.", action: "Disconnect", danger: true })) run(() => api("DELETE", `connections/${c.client_id}`), "Disconnected"); }}>Disconnect</Button></li>))}</ul> : <p className="border-y border-line py-3 text-sm text-soft">Nothing is connected.</p>}
      <details className="mt-6 text-sm"><summary className="w-fit font-medium text-accent-text">Access tokens for other MCP clients</summary>
        <p className="mt-3 mb-3 text-soft">For clients that can send an Authorization header but can&apos;t sign in. A token can do everything the Claude connection can. Keep it secret.</p>
        {fresh && <div className="mb-4 rounded-md bg-accent-wash p-3"><p className="mb-2">Copy this now. It won&apos;t be shown again.</p><CopyField value={fresh} label="New access token" /></div>}
        <ul className="divide-y divide-line">{tokens.map((t) => <li key={t.id} className="flex items-center justify-between gap-4 py-2.5"><span>{t.name}<span className="block text-xs text-soft">Ends in {t.hint}. {t.last_used_at ? <>Last used <Ago date={t.last_used_at} /></> : "Never used"}</span></span><Button kind="danger" disabled={busy} onClick={() => run(() => api("DELETE", `tokens/${t.id}`), "Token deleted")}>Delete</Button></li>)}</ul>
        <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget; const name = formText(new FormData(el), "name"); await run(async () => setFresh((await api<{ token: string }>("POST", "tokens", { name })).token)); el.reset(); }}>
          <Input name="name" aria-label="Token name" placeholder="Name, for example My laptop" required maxLength={80} /><Button type="submit" disabled={busy} className="shrink-0">Create token</Button>
        </form>
      </details>
    </>
  );
}
