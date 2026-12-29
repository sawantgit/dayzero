const BROWSERS: [RegExp, string][] = [[/\bEdg(A|iOS)?\//, "Edge"], [/\bOPR\/|\bOpera\b/, "Opera"], [/SamsungBrowser\//, "Samsung Internet"], [/\bFirefox\/|\bFxiOS\//, "Firefox"], [/HeadlessChrome\//, "Automated Chrome"], [/\bChrome\/|\bCriOS\//, "Chrome"], [/\bSafari\//, "Safari"]];
const SYSTEMS: [RegExp, string][] = [[/\biPhone\b/, "iPhone"], [/\biPad\b/, "iPad"], [/\bAndroid\b/, "Android"], [/\bWindows\b/, "Windows"], [/\bCrOS\b/, "ChromeOS"], [/\bMac OS X\b/, "Mac"], [/\bLinux\b/, "Linux"]];

/** "Chrome on Android". The full browser description, which is close to unique, is never kept. */
export function deviceName(userAgent: string | null) {
  if (!userAgent) return null;
  const find = (list: [RegExp, string][]) => list.find(([r]) => r.test(userAgent))?.[1];
  const browser = find(BROWSERS), system = find(SYSTEMS);
  return browser && system ? `${browser} on ${system}` : browser ?? system ?? "Another app";
}
/** "Ranchi, India", from the town Vercel works out for each request. Null on hosts that don't say. */
export function placeName(city: string | null, country: string | null) {
  let town = "", land = "";
  try { town = decodeURIComponent(city ?? "").trim().slice(0, 80); } catch { /* not a readable name */ }
  try { land = /^[A-Z]{2}$/.test(country ?? "") ? new Intl.DisplayNames("en", { type: "region" }).of(country!) ?? "" : ""; } catch { /* unknown code */ }
  return [town, land].filter(Boolean).join(", ") || null;
}
