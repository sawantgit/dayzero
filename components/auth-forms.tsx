"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, formText } from "./feedback";
import { Button, Field, Input } from "./ui";

/** One click, no account. `auto` opens it as soon as the page has loaded, for the /demo link. */
export function DemoButton({ kind = "plain", big, auto, children = "Open the demo" }: { kind?: "plain" | "primary" | "quiet"; big?: boolean; auto?: boolean; children?: string }) {
  const [state, set] = useState<"idle" | "busy" | string>("idle"), started = useRef(false);
  const open = useCallback(async () => {
    set("busy");
    try { await api("POST", "auth/demo"); location.assign("/overview"); } catch (e) { set((e as Error).message); }
  }, []);
  useEffect(() => { if (auto && !started.current) { started.current = true; void open(); } }, [auto, open]);
  return (
    <span className="inline-flex flex-col">
      <Button kind={kind} disabled={state === "busy"} className={big ? "!min-h-12 !px-6 !text-base" : undefined} onClick={open}>{state === "busy" ? "Preparing your demo…" : children}</Button>
      {state !== "idle" && state !== "busy" && <span role="alert" className="mt-2 text-sm text-late">{state}</span>}
    </span>
  );
}

const Alert = ({ children }: { children: string }) => <p role="alert" className="rounded-md bg-late-wash px-3 py-2 text-sm text-late">{children}</p>;
/** Email, then the code from it with a new password. */
export function ForgotForm() {
  const [email, setEmail] = useState(""), [step, setStep] = useState<"email" | "code">("email"), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(""); try { await fn(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  if (step === "email") return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const to = formText(new FormData(e.currentTarget), "email"); void run(async () => { await api("POST", "auth/forgot", { email: to }); setEmail(to); setStep("code"); }); }}>
      <p className="mb-6 text-soft">Enter the email you signed up with. We&apos;ll send you a 6-digit code.</p>
      <Field label="Email"><Input name="email" type="email" autoComplete="email" required defaultValue={email} autoFocus /></Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" kind="primary" className="w-full" disabled={busy}>{busy ? "One moment…" : "Email me a code"}</Button>
    </form>
  );
  return (
    <form key="code" className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => { await api("POST", "auth/reset", { email, code: formText(f, "code"), password: String(f.get("password")) }); location.assign("/overview"); }); }}>
      <p className="mb-6 text-soft">If <span className="font-medium break-all text-ink">{email}</span> has an account, a code is on its way from Neon Auth, the service that sends it. It can take a minute, so check spam too.</p>
      <Field label="Code"><Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} required autoFocus className="num !text-lg tracking-[0.2em]" /></Field>
      <Field label="New password" hint="At least 10 characters. You'll be logged out in every other browser."><Input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} /></Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" kind="primary" className="w-full" disabled={busy}>{busy ? "One moment…" : "Change password and log in"}</Button>
      <button type="button" className="text-sm font-medium text-accent-text underline underline-offset-2" onClick={() => { setError(""); setStep("email"); }}>Send a new code</button>
    </form>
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
        {!register && <p className="!mt-2.5 text-sm"><Link href="/forgot" className="font-medium text-accent-text underline underline-offset-2">Forgot your password?</Link></p>}
        {error && <Alert>{error}</Alert>}
        <Button type="submit" kind="primary" className="w-full" disabled={busy}>{busy ? "One moment…" : register ? "Create account" : "Log in"}</Button>
      </form>
      <p className="mt-5 text-sm text-soft">
        {register ? "Already have an account? " : "New to DayZero? "}
        <Link className="font-medium text-accent-text underline underline-offset-2" href={(register ? "/login" : "/register") + q}>{register ? "Log in" : "Create an account"}</Link>
      </p>
    </>
  );
}
