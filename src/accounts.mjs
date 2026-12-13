// Accounts for the web app: each student signs in and sees only the lessons they made.
// Everything stays on this computer in data/accounts.json (git-ignored):
//   users     email, a random salt and the scrypt hash of the password (never the password)
//   sessions  the SHA-256 of each sign-in token (the token itself lives only in the browser's cookie)
//   owners    which account made which lesson
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
const KEYLEN = 64, SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_DAYS = 30;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const sha = (s) => createHash("sha256").update(s).digest("hex");

export class AccountError extends Error {
  constructor(message, field) { super(message); this.field = field; }
}

/** Opens (or creates) the account store in `dir`. */
export async function openAccounts(dir) {
  const file = path.join(dir, "accounts.json");
  let db = await readFile(file, "utf8").then(JSON.parse, () => ({ users: [], sessions: {}, owners: {} }));
  let writing = Promise.resolve();
  // One write at a time, through a temporary file, so a crash never leaves half a file.
  const save = () => (writing = writing.then(async () => {
    await mkdir(dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(db, null, 1));
    await rename(tmp, file);
  }));
  const cleanEmail = (e) => String(e ?? "").trim().toLowerCase();
  const byEmail = (email) => db.users.find((u) => u.email === email);

  // Failed sign-ins per email and per address: at most 10 in 15 minutes, then wait.
  const tries = new Map();
  const limited = (key) => { const now = Date.now(), list = (tries.get(key) ?? []).filter((t) => now - t < 15 * 60_000); tries.set(key, list); return list.length >= 10; };
  const failed = (key) => tries.set(key, [...(tries.get(key) ?? []), Date.now()]);

  async function newSession(userId) {
    const token = randomBytes(32).toString("base64url");
    db.sessions[sha(token)] = { user: userId, expires: Date.now() + SESSION_DAYS * 86400_000 };
    // Drop sessions that have run out.
    for (const [k, s] of Object.entries(db.sessions)) if (s.expires < Date.now()) delete db.sessions[k];
    await save();
    return token;
  }
  const publicUser = (u) => u && { id: u.id, email: u.email, created: u.created };

  return {
    async signUp(emailIn, password) {
      const email = cleanEmail(emailIn);
      if (!EMAIL.test(email)) throw new AccountError("Write an email address with an @, like name@school.edu.", "email");
      if (typeof password !== "string" || password.length < 8) throw new AccountError("Use a password of at least 8 characters.", "password");
      if (password.length > 200) throw new AccountError("Use a password of at most 200 characters.", "password");
      if (byEmail(email)) throw new AccountError("An account with this email already exists. Sign in instead.", "email");
      const salt = randomBytes(16).toString("base64");
      const hash = (await scrypt(password, salt, KEYLEN, SCRYPT)).toString("base64");
      const user = { id: randomUUID(), email, salt, hash, created: new Date().toISOString() };
      db.users.push(user);
      return { user: publicUser(user), token: await newSession(user.id) };
    },
    async signIn(emailIn, password, from = "") {
      const email = cleanEmail(emailIn);
      if (limited(email) || limited(from)) throw new AccountError("Too many tries. Wait 15 minutes, then sign in again.", "password");
      const user = byEmail(email);
      // Hash even for an unknown email, so the answer takes the same time either way.
      const salt = user?.salt ?? "no-such-user-salt";
      const hash = await scrypt(String(password ?? ""), salt, KEYLEN, SCRYPT);
      if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, "base64"))) {
        failed(email); failed(from);
        throw new AccountError("That email and password don't match an account.", "password");
      }
      return { user: publicUser(user), token: await newSession(user.id) };
    },
    /** The signed-in user for a token, or null. */
    who(token) {
      if (!token) return null;
      const s = db.sessions[sha(token)];
      if (!s || s.expires < Date.now()) return null;
      return publicUser(db.users.find((u) => u.id === s.user));
    },
    async signOut(token) {
      if (token && db.sessions[sha(token)]) { delete db.sessions[sha(token)]; await save(); }
    },
    owner: (lessonId) => db.owners[lessonId] ?? null,
    async setOwner(lessonId, userId) { db.owners[lessonId] = userId; await save(); },
    lessonsOf: (userId) => Object.entries(db.owners).filter(([, u]) => u === userId).map(([id]) => id),
  };
}

/** The value of one cookie from a Cookie header. */
export function cookie(header, name) {
  for (const part of String(header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    // A cookie that is not valid percent-encoding is no session, not an error on every page.
    if (k === name) { try { return decodeURIComponent(v.join("=")); } catch { return null; } }
  }
  return null;
}
