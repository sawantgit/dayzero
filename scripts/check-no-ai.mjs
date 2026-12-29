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
// The server calls out to one place only: lib/google.ts downloads Google's public sign-in keys for the owner's admin login.
const ALLOWED = "lib/google.ts";
const google = readFileSync(ALLOWED, "utf8").match(/https:\/\/[^"\s]+/g).filter((u) => !u.startsWith("https://accounts.google.com"));
if (google.join() !== "https://www.googleapis.com/oauth2/v3/certs") hits.push(`${ALLOWED} contacts something other than Google's sign-in keys: ${google.join(", ")}`);
const fetches = files.filter((f) => /^(app|lib)\/.*\.tsx?$/.test(f) && f !== ALLOWED).filter((f) => /\bfetch\(|https?\.request|axios|undici/.test(readFileSync(f, "utf8")));
if (fetches.length) hits.push(`server code makes network calls: ${fetches.join(", ")}`);
if (hits.length) { console.error("AI references or outbound calls found:\n" + hits.join("\n")); process.exit(1); }
console.log(`No AI providers, SDKs, endpoints or keys in ${files.length} files. The server's only outbound request is for Google's public sign-in keys.`);
