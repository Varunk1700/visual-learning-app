// The text read out of a student's PDF, kept so the same PDF uploaded again by the same account costs no
// Gemini request. An entry is found by:
//   - the PDF's own bytes (SHA-256), never its file name, so two files called "notes.pdf" never meet;
//   - the account (hashed), so one student's document is never given to another account;
//   - the extraction version (a hash of the instructions, schema and model), so changing how PDFs are read
//     starts afresh instead of reusing text read the old way.
// Entries live in <dir>/<account hash>/<pdf hash>-<version>.json, written whole or not at all. They hold the
// student's own material in plain text on this computer, like the notes box does; nothing here leaves it.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const sha = (x) => createHash("sha256").update(x).digest("hex");

/** A short id for how PDFs are read: change any part and old entries are no longer used. */
export const extractionVersion = ({ system, prompt, schema, model }) => sha(JSON.stringify({ v: 1, system, prompt, schema, model })).slice(0, 16);

export function pdfCacheFile(dir, { account, pdf, version }) {
  if (!account) throw new Error("a PDF cache entry needs an account");
  if (!Buffer.isBuffer(pdf) || !pdf.length) throw new Error("a PDF cache entry needs the PDF's bytes");
  return path.join(dir, sha("account\n" + account).slice(0, 16), `${sha(pdf)}-${version}.json`);
}

/** The saved { title, text } for this PDF, account and version, or null. */
export async function readPdfText(dir, key) {
  const saved = await readFile(pdfCacheFile(dir, key), "utf8").then(JSON.parse, () => null);
  return saved && typeof saved.text === "string" && typeof saved.title === "string" ? { title: saved.title, text: saved.text } : null;
}

export async function savePdfText(dir, key, { title, text }) {
  const file = pdfCacheFile(dir, key);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ title, text, saved: new Date().toISOString() }));
  await rename(tmp, file);
}
