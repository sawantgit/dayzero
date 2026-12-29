"use client";
import Link from "next/link";
import { useState } from "react";
import { api, formText } from "./feedback";
import { Button, Field, Input } from "./ui";

export function DemoButton({ kind = "plain", children = "Open the demo" }: { kind?: "plain" | "primary"; children?: string }) {
  const [state, set] = useState<"idle" | "busy" | string>("idle");
  return (
    <span className="inline-flex flex-col">
      <Button kind={kind} disabled={state === "busy"} onClick={async () => {
        set("busy");
        try { await api("POST", "auth/demo"); location.assign("/overview"); } catch (e) { set((e as Error).message); }
      }}>{state === "busy" ? "Preparing your demo…" : children}</Button>
      {state !== "idle" && state !== "busy" && <span role="alert" className="mt-2 text-sm text-late">{state}</span>}
    </span>
  );
}

export function AuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";
  const q = next === "/overview" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true); setError("");
        try {
          const body = { email: formText(f, "email"), password: String(f.get("password")) };
          await api("POST", `auth/${mode}`, register ? { ...body, name: formText(f, "name"), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } : body);
          location.assign(register && next === "/overview" ? "/onboarding" : next);
        } catch (err) { setError((err as Error).message); setBusy(false); }
      }}>
        {register && <Field label="Name"><Input name="name" autoComplete="name" required maxLength={80} /></Field>}
        <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" hint={register ? "At least 10 characters." : undefined}><Input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 10 : undefined} /></Field>
        {error && <p role="alert" className="rounded-md bg-late-wash px-3 py-2 text-sm text-late">{error}</p>}
        <Button type="submit" kind="primary" className="w-full" disabled={busy}>{busy ? "One moment…" : register ? "Create account" : "Log in"}</Button>
      </form>
      <p className="mt-5 text-sm text-soft">
        {register ? "Already have an account? " : "New to DayZero? "}
        <Link className="font-medium text-accent-text underline underline-offset-2" href={(register ? "/login" : "/register") + q}>{register ? "Log in" : "Create an account"}</Link>
      </p>
    </>
  );
}
