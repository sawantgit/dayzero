// Fails if any AI provider, SDK, endpoint or key name appears in the app, its config or its installed packages.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const BANNED = /openai|@anthropic-ai|api\.anthropic\.com|anthropic[_-]?api|gemini|generativelanguage|openrouter|langchain|llama|mistral|cohere|hugging ?face|replicate\.com|groq|ollama|@ai-sdk|ai_gateway/i;
const SELF = /^(scripts\/check-no-ai\.mjs|README\.md|docs\/.*\.md)$/;
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).trim().split("\n");
const hits = [];
for (const f of files) {
  if (SELF.test(f)) continue;
  if (f === "package-lock.json") {
    for (const name of Object.keys(JSON.parse(readFileSync(f, "utf8")).packages)) if (BANNED.test(name)) hits.push(`${f}: ${name}`);
    continue;
  }
  readFileSync(f, "utf8").split("\n").forEach((line, i) => { if (BANNED.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`); });
}
// The server calls out from two files only. lib/email-code.ts asks Neon Auth to send and check emailed codes.
const ALLOWED = "lib/email-code.ts";
const source = readFileSync(ALLOWED, "utf8");
if (/https?:\/\//.test(source) || (source.match(/\bfetch\(/g) ?? []).length !== 1 || !source.includes("fetch(`${process.env.NEON_AUTH_BASE_URL")) hits.push(`${ALLOWED} may only contact NEON_AUTH_BASE_URL`);
// lib/google.ts downloads Google's public signing keys, to check "Continue with Google".
const KEYS = "lib/google.ts", google = readFileSync(KEYS, "utf8");
if ((google.match(/\bfetch\(/g) ?? []).length !== 1 || !google.includes("fetch(KEYS_URL,") || !google.includes('KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs"')) hits.push(`${KEYS} may only download Google's signing keys`);
const fetches = files.filter((f) => /^(app|lib)\/.*\.tsx?$/.test(f) && f !== ALLOWED && f !== KEYS).filter((f) => /\bfetch\(|https?\.request|axios|undici/.test(readFileSync(f, "utf8")));
if (fetches.length) hits.push(`server code makes network calls: ${fetches.join(", ")}`);
if (hits.length) { console.error("AI references or outbound calls found:\n" + hits.join("\n")); process.exit(1); }
console.log(`No AI providers, SDKs, endpoints or keys in ${files.length} files. The server's only outbound requests send and check emailed codes, and download Google's signing keys.`);
