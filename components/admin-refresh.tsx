"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Reloads the numbers every 20 seconds, only while the admin page is on screen. */
export function AdminRefresh() {
  const router = useRouter();
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") router.refresh(); };
    const t = setInterval(go, 20_000);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [router]);
  return null;
}
