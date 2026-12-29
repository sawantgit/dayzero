"use client";
import { useEffect, useState } from "react";
/** Relative time, worked out in the browser so server and client never disagree. */
export function Ago({ date }: { date: Date | string }) {
  const iso = new Date(date).toISOString();
  const [text, set] = useState(iso.slice(0, 10));
  useEffect(() => {
    const s = (Date.now() - Date.parse(iso)) / 1000;
    const f = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    set(s < 60 ? "just now" : s < 3600 ? f.format(-Math.floor(s / 60), "minute") : s < 86400 ? f.format(-Math.floor(s / 3600), "hour") : f.format(-Math.floor(s / 86400), "day"));
  }, [iso]);
  return <time dateTime={iso}>{text}</time>;
}
