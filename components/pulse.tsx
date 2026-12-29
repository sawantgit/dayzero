"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pageName } from "@/lib/domain/pages";

const KEY = "dz_visit";
let memory = "";
function visitId() {
  try {
    const old = sessionStorage.getItem(KEY);
    if (old) return old;
    const id = crypto.randomUUID();
    sessionStorage.setItem(KEY, id);
    return id;
  } catch { return (memory ||= crypto.randomUUID()); }
}

/** Tells the owner's admin page that this tab is open: a random ID and the section, once a minute while visible. */
export function Pulse() {
  const path = usePathname();
  const page = path.startsWith("/admin") ? null : pageName(path);
  useEffect(() => {
    if (!page || navigator.webdriver) return; // automated tests are not visitors
    const send = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/pulse", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: visitId(), page }) }).catch(() => {});
    };
    const first = setTimeout(send, 1500), timer = setInterval(send, 60_000); // after the page has settled
    document.addEventListener("visibilitychange", send);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", send); };
  }, [page]);
  return null;
}
