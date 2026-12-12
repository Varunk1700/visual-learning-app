// Text read from a PDF is kept by the PDF's content, the account and the extraction version: the same PDF
// from the same account costs no second request, and nothing is shared between accounts or by file name.
// The web server runs with canned Gemini answers (tests/helpers/mock-gemini.mjs): no request leaves the computer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { pdfCacheFile, readPdfText, savePdfText, extractionVersion } from "../src/pdfcache.mjs";
import { ok } from "./helpers/gemini-answers.mjs";

const pdfA = Buffer.from("%PDF-1.4\nsynthetic test notes A: friction\n%%EOF");
const pdfB = Buffer.from("%PDF-1.4\nsynthetic test notes B: refraction\n%%EOF");

test("entries are told apart by content, account and version, never by name", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "krwal-pdfcache-"));
  try {
    const v1 = extractionVersion({ system: "s", prompt: "p", schema: {}, model: "m" });
    assert.notEqual(v1, extractionVersion({ system: "s2", prompt: "p", schema: {}, model: "m" }));
    assert.notEqual(v1, extractionVersion({ system: "s", prompt: "p", schema: {}, model: "m2" }));
    await savePdfText(dir, { account: "alice", pdf: pdfA, version: v1 }, { title: "Friction", text: "A" });
    assert.deepEqual(await readPdfText(dir, { account: "alice", pdf: pdfA, version: v1 }), { title: "Friction", text: "A" });
    assert.equal(await readPdfText(dir, { account: "bob", pdf: pdfA, version: v1 }), null, "another account");
    assert.equal(await readPdfText(dir, { account: "alice", pdf: pdfB, version: v1 }), null, "other content");
    assert.equal(await readPdfText(dir, { account: "alice", pdf: pdfA, version: "other" }), null, "another version");
    assert.ok(!pdfCacheFile(dir, { account: "alice", pdf: pdfA, version: v1 }).includes("alice"), "the account is hashed");
    assert.throws(() => pdfCacheFile(dir, { account: "", pdf: pdfA, version: v1 }), /account/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

let server, base, dir, mock;
const cookies = {};
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "krwal-pdfweb-"));
  mock = path.join(dir, "answers.json");
  await writeFile(mock, JSON.stringify([ok({ title: "Friction", text: "Text of A" }), ok({ title: "Friction", text: "Text of A, read for B" }), ok({ title: "Refraction", text: "Text of B" })]));
  const env = { ...process.env, KRWAL_DATA: path.join(dir, "data"), KRWAL_PDF_CACHE: path.join(dir, "pdf"), GEMINI_USAGE: path.join(dir, "usage"),
    GEMINI_API_KEY: "test-key-not-real", MOCK_GEMINI: mock };
  delete env.GEMINI_MODEL; delete env.KRWAL_DAILY_LIMITS;
  server = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("tests/helpers/mock-gemini.mjs")).href, "scripts/web.mjs", "--port", "0"], { env });
  let out = "";
  server.stdout.on("data", (d) => (out += d));
  while (!/127\.0\.0\.1:(\d+)/.test(out)) await once(server.stdout, "data");
  base = `http://127.0.0.1:${out.match(/127\.0\.0\.1:(\d+)/)[1]}`;
  for (const who of ["a", "b"]) {
    const r = await fetch(`${base}/api/signup`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: `${who}-${randomBytes(3).toString("hex")}@example.test`, password: randomBytes(12).toString("base64url") }) });
    assert.equal(r.status, 200);
    cookies[who] = r.headers.get("set-cookie").split(";")[0];
  }
});
after(async () => { server.kill(); await rm(dir, { recursive: true, force: true }); });
const upload = async (who, pdf) => (await fetch(`${base}/api/notes/pdf`, { method: "POST", headers: { cookie: cookies[who], "content-type": "application/pdf" }, body: pdf })).json();
const requests = async () => (await readFile(mock + ".log", "utf8").catch(() => "")).trim().split("\n").filter(Boolean).length;

test("the same PDF from the same account is read once; another account or other content is read afresh", async () => {
  const first = await upload("a", pdfA);
  assert.equal(first.text, "Text of A"); assert.equal(first.cached, false);
  assert.equal(await requests(), 1);
  const again = await upload("a", pdfA);
  assert.equal(again.text, "Text of A"); assert.equal(again.cached, true);
  assert.equal(await requests(), 1, "no second request for the same PDF");
  const otherAccount = await upload("b", pdfA);
  assert.equal(otherAccount.cached, false); assert.equal(otherAccount.text, "Text of A, read for B");
  assert.equal(await requests(), 2, "another account never gets the first account's text");
  const otherContent = await upload("a", pdfB);
  assert.equal(otherContent.cached, false); assert.equal(otherContent.text, "Text of B");
  assert.equal(await requests(), 3);
  assert.equal((await readdir(path.join(dir, "pdf"))).length, 2);
  const logs = (await readdir(path.join(dir, "usage"))).filter((f) => f.startsWith("attempts"));
  const ledger = (await Promise.all(logs.map((f) => readFile(path.join(dir, "usage", f), "utf8")))).join("");
  assert.ok(!ledger.includes("synthetic test notes") && !ledger.includes("Text of"), "no PDF content in the usage log");
});
