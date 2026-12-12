// Accounts: passwords are hashed, sessions work and end, and each account sees only its own lessons.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { openAccounts, cookie, AccountError } from "../src/accounts.mjs";

const secret = () => randomBytes(12).toString("base64url");

test("sign up, sign in, sign out, and lessons kept per account", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "krwal-"));
  try {
    const a = await openAccounts(dir);
    const pa = secret(), pb = secret();
    const one = await a.signUp("One@Example.test", pa), two = await a.signUp("two@example.test", pb);
    assert.equal(one.user.email, "one@example.test");
    await assert.rejects(a.signUp("one@example.test", secret()), AccountError);
    await assert.rejects(a.signUp("not-an-email", secret()), /email/);
    await assert.rejects(a.signUp("three@example.test", "short"), /8 characters/);

    // Stored: a hash and a salt, never the password or the raw token.
    const raw = await readFile(path.join(dir, "accounts.json"), "utf8");
    assert.ok(!raw.includes(pa) && !raw.includes(pb) && !raw.includes(one.token));

    assert.equal(a.who(one.token).email, "one@example.test");
    assert.equal(a.who("made-up"), null);
    await assert.rejects(a.signIn("one@example.test", pb), /don't match/);
    await assert.rejects(a.signIn("nobody@example.test", pa), /don't match/);
    const again = await a.signIn("ONE@example.test", pa);
    assert.equal(a.who(again.token).id, one.user.id);

    // Account one has no lessons; account two has exactly one.
    await a.setOwner("heart-pumping", two.user.id);
    assert.deepEqual(a.lessonsOf(one.user.id), []);
    assert.deepEqual(a.lessonsOf(two.user.id), ["heart-pumping"]);
    assert.equal(a.owner("heart-pumping"), two.user.id);

    await a.signOut(one.token);
    assert.equal(a.who(one.token), null);
    assert.equal(a.who(again.token).email, "one@example.test"); // other sessions stay

    // A fresh open reads the same file.
    const b = await openAccounts(dir);
    assert.deepEqual(b.lessonsOf(two.user.id), ["heart-pumping"]);
    assert.equal(b.who(two.token).email, "two@example.test");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("too many wrong passwords wait 15 minutes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "krwal-"));
  try {
    const a = await openAccounts(dir);
    const p = secret();
    await a.signUp("x@example.test", p);
    for (let i = 0; i < 10; i++) await assert.rejects(a.signIn("x@example.test", "wrong-" + i, "addr"));
    await assert.rejects(a.signIn("x@example.test", p, "other"), /Too many tries/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("cookie reads one value", () => {
  assert.equal(cookie("a=1; krwal=abc%3D; b=2", "krwal"), "abc=");
  assert.equal(cookie("", "krwal"), null);
});
