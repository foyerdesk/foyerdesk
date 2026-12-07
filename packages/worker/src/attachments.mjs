// Attachments: what a customer may send, and how a file that comes back from Chatwoot is shown. Pure functions, no I/O, so they are tested without a server.
// Rules (docs/ROADMAP.md row 3): a short allow-list of documents and pictures, a size limit, no active content, and the type is decided by the first bytes of
// the file, never by its name or by the type the browser claims. A name or a declared type can say anything; the bytes cannot.

export const LIMITS = Object.freeze({ files: 5, fileBytes: 10 * 1024 * 1024, totalBytes: 20 * 1024 * 1024, nameMax: 100 });
// How much a customer may upload in an hour (the write limit of 30 a minute alone would allow hundreds of MB a minute). The operator can change it (ATTACHMENT_HOURLY_MB).
export const HOURLY_BYTES = 100 * 1024 * 1024;
export const hourlyBytes = (env) => { const mb = Number(env?.ATTACHMENT_HOURLY_MB); return Number.isFinite(mb) && mb > 0 ? Math.floor(mb * 1024 * 1024) : HOURLY_BYTES; };
// history: [{ at, bytes }] of the uploads of the last hour (older ones are dropped). Returns { ok, history } with `add` bytes recorded when it is ok.
export function chargeUpload(history, now, add, limit = HOURLY_BYTES) {
  const recent = history.filter((entry) => now - entry.at < 3600 * 1000);
  const used = recent.reduce((sum, entry) => sum + entry.bytes, 0);
  return used + add > limit ? { ok: false, history: recent } : { ok: true, history: [...recent, { at: now, bytes: add }] };
}
// And in a day (UTC), so one account cannot fill the disk by staying under the hourly budget all day. ATTACHMENT_DAILY_MB changes it. Kept in the
// customer's object storage (one small record), so a restart of the object does not forget it.
export const DAILY_BYTES = 300 * 1024 * 1024;
export const dailyBytes = (env) => { const mb = Number(env?.ATTACHMENT_DAILY_MB); return Number.isFinite(mb) && mb > 0 ? Math.floor(mb * 1024 * 1024) : DAILY_BYTES; };
// record: { day: "YYYY-MM-DD", bytes } of the last upload day, or undefined. Returns { ok, record }; a refusal changes nothing.
export function chargeDaily(record, now, add, limit = DAILY_BYTES) {
  const day = new Date(now).toISOString().slice(0, 10);
  const used = record?.day === day && Number.isFinite(record.bytes) ? record.bytes : 0;
  return used + add > limit ? { ok: false, record: { day, bytes: used } } : { ok: true, record: { day, bytes: used + add } };
}
// The request carries the files plus a little form framing.
export const REQUEST_BYTES = LIMITS.totalBytes + 64 * 1024;

const startsWith = (bytes, ...sig) => sig.every((b, i) => bytes[i] === b);
const ascii = (bytes, from, text) => [...text].every((ch, i) => bytes[from + i] === ch.charCodeAt(0));
const tail = (bytes, size = 262144) => bytes.subarray(Math.max(0, bytes.length - size));
// Is `needle` somewhere in `bytes`? (the central directory of a zip is at its end and holds the entry names in clear)
const contains = (bytes, needle) => {
  const n = [...needle].map((c) => c.charCodeAt(0));
  outer: for (let i = 0; i + n.length <= bytes.length; i += 1) { for (let j = 0; j < n.length; j += 1) if (bytes[i + j] !== n[j]) continue outer; return true; }
  return false;
};
const zip = (bytes) => startsWith(bytes, 0x50, 0x4b, 0x03, 0x04);
// Plain text: no NUL and no other control byte except tab, line feeds, form feed; the first 8 KB decide.
const text = (bytes) => { for (const b of bytes.subarray(0, 8192)) if (b === 0 || (b < 32 && ![9, 10, 12, 13].includes(b)) || b === 127) return false; return true; };

// extension -> { mime, image, check(bytes) }. `image` marks the raster pictures that may be shown inline; everything else is only ever downloaded.
export const TYPES = Object.freeze({
  pdf: { mime: "application/pdf", check: (b) => ascii(b, 0, "%PDF-") },
  png: { mime: "image/png", image: true, check: (b) => startsWith(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) },
  jpg: { mime: "image/jpeg", image: true, check: (b) => startsWith(b, 0xff, 0xd8, 0xff) },
  jpeg: { mime: "image/jpeg", image: true, check: (b) => startsWith(b, 0xff, 0xd8, 0xff) },
  gif: { mime: "image/gif", image: true, check: (b) => ascii(b, 0, "GIF87a") || ascii(b, 0, "GIF89a") },
  webp: { mime: "image/webp", image: true, check: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP") },
  doc: { mime: "application/msword", check: (b) => startsWith(b, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1) },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: (b) => zip(b) && contains(tail(b), "word/") && !contains(tail(b), "vbaProject.bin") },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: (b) => zip(b) && contains(tail(b), "xl/") && !contains(tail(b), "vbaProject.bin") },
  odt: { mime: "application/vnd.oasis.opendocument.text", check: (b) => zip(b) && ascii(b, 30, "mimetype") && ascii(b, 38, "application/vnd.oasis.opendocument.text") },
  rtf: { mime: "application/rtf", check: (b) => ascii(b, 0, "{\\rtf") },
  txt: { mime: "text/plain", check: text },
  csv: { mime: "text/csv", check: text },
});
export const ACCEPT = Object.keys(TYPES).map((ext) => "." + ext).join(",");

export const extensionOf = (name) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name ?? "")); return m ? m[1].toLowerCase() : ""; };

// A file name that is safe to store, show and put in a header: no path, no control or direction-changing characters, no leading dot, at most nameMax characters
// with the extension kept. "evil\u202Egnp.exe" must not read as "evilexe.png" and "../../x.pdf" must not be a path.
const UNSAFE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
export function cleanFileName(name) {
  // A name can be as long as the whole request; the patterns below must never see more than a few hundred characters (a name of 200,000 dots took 18 seconds).
  // The start and the end are kept, so the extension survives.
  const given = String(name ?? "");
  const bounded = given.length > 400 ? given.slice(0, 300) + given.slice(-100) : given;
  let base = bounded.normalize("NFC").replace(UNSAFE, "").split(/[\\/]/).pop().trim();
  base = base.replace(/[^\p{L}\p{N} ._()+&,'-]/gu, "_").replace(/\s+/g, " ").replace(/^[. ]+/, "").replace(/[. ]+$/, "");
  if (!base) return "file";
  if (base.length > LIMITS.nameMax) { const ext = extensionOf(base); const room = LIMITS.nameMax - (ext ? ext.length + 1 : 0); base = base.slice(0, Math.max(1, room)) + (ext ? "." + ext : ""); }
  return base;
}

// files: [{ name, bytes: Uint8Array }]. Returns { files: [{ name, mime, bytes }] } or { error }.
export function checkFiles(files) {
  const list = Array.isArray(files) ? files : [];
  if (list.length > LIMITS.files) return { error: "too_many_files" };
  let total = 0;
  const accepted = [];
  for (const file of list) {
    const bytes = file?.bytes;
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { error: "file_empty" };
    if (bytes.length > LIMITS.fileBytes) return { error: "file_too_large" };
    total += bytes.length;
    if (total > LIMITS.totalBytes) return { error: "files_too_large" };
    const name = cleanFileName(file.name), ext = extensionOf(name), type = TYPES[ext];
    if (!type) return { error: "file_type_not_allowed" };
    if (!type.check(bytes)) return { error: "file_content_mismatch" }; // "photo.png" that is not a PNG, an executable renamed to .pdf, HTML named .jpg
    accepted.push({ name, mime: type.mime, bytes });
  }
  return { files: accepted };
}

// What is shown to the customer for an attachment of a message that came from Chatwoot (an operator can attach anything, so nothing is trusted):
// pictures only when the extension is a raster picture AND the first bytes agree; everything else is a download with a neutral type.
export function deliveryOf(name, head) {
  const ext = extensionOf(name), type = TYPES[ext];
  if (type?.image && head && type.check(head)) return { inline: true, contentType: type.mime };
  return { inline: false, contentType: "application/octet-stream" };
}

// Name of a Chatwoot attachment: its address ends with the file name (Active Storage: /rails/active_storage/blobs/redirect/<id>/<name>).
export function nameFromUrl(url) {
  try { return cleanFileName(decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "")); } catch { return "file"; }
}

// The short description of an attachment that goes to the page. No address: the page asks the Worker, which checks the owner first.
export function describe(attachment) {
  const name = nameFromUrl(attachment?.data_url), size = Number.isSafeInteger(attachment?.file_size) && attachment.file_size >= 0 ? attachment.file_size : 0;
  const image = attachment?.file_type === "image" && TYPES[extensionOf(name)]?.image === true;
  return { id: attachment.id, name, size, image };
}

// Content-Disposition for a download: ASCII fallback plus the real name in the RFC 5987 form.
export function dispositionHeader(inline, name) {
  const fallback = name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\;]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}`;
}

// Chatwoot builds a file's address from its own idea of its public name (FRONTEND_URL), which after a move or behind a proxy is not the address the Worker is
// configured with. The part that matters, /rails/active_storage/..., is signed and does not depend on the host, so such a path is always fetched from the configured
// Chatwoot, whatever host the address names. Any other address must be Chatwoot itself or a host the operator listed (object storage). Returns the address to fetch or null.
const ACTIVE_STORAGE = /^\/rails\/active_storage\//;
export function resolveSource(url, chatwootOrigin, extraHosts = "") {
  let target;
  try { target = new URL(url); } catch { return null; }
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password) return null;
  if (ACTIVE_STORAGE.test(target.pathname)) return new URL(target.pathname + target.search, chatwootOrigin).href;
  return allowedSource(url, chatwootOrigin, extraHosts) ? target.href : null;
}

// Addresses the Worker may fetch an attachment from: the Chatwoot origin itself, plus hosts the operator lists (object storage). Always https.
export function allowedSource(url, chatwootOrigin, extraHosts = "") {
  let target;
  try { target = new URL(url); } catch { return false; }
  if (target.protocol !== "https:" || target.username || target.password) return false;
  if (target.origin === new URL(chatwootOrigin).origin) return true;
  return String(extraHosts).split(",").map((h) => h.trim().toLowerCase()).filter(Boolean).includes(target.hostname.toLowerCase());
}
