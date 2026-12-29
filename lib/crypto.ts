import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (p: string, s: Buffer, n: number, o: object) => Promise<Buffer>;
const OPTS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const randomToken = (prefix = "", bytes = 32) => prefix + randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const sha256url = (s: string) => createHash("sha256").update(s).digest("base64url");

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scrypt(pw.normalize("NFKC"), salt, 32, OPTS)).toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  const want = Buffer.from(hash, "base64");
  const got = await scrypt(pw.normalize("NFKC"), Buffer.from(salt, "base64"), 32, OPTS);
  return timingSafeEqual(want, got);
}
