import assert from "node:assert/strict";
import test from "node:test";
import { ACCEPT, HOURLY_BYTES, LIMITS, TYPES, allowedSource, chargeDaily, chargeUpload, dailyBytes, DAILY_BYTES, hourlyBytes, resolveSource, checkFiles, cleanFileName, deliveryOf, describe, dispositionHeader, extensionOf, nameFromUrl } from "../src/attachments.mjs";

const bytes = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const pad = (head, size = 64) => { const out = new Uint8Array(Math.max(size, head.length)); out.set(head); return out; };
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "IHDR");
const JPG = bytes([0xff, 0xd8, 0xff, 0xe0], "JFIF");
const PDF = bytes("%PDF-1.7\n%...");
const zipWith = (entry) => bytes([0x50, 0x4b, 0x03, 0x04], new Array(60).fill(0), entry);
const OK = {
  "cv.pdf": PDF, "shot.png": PNG, "photo.jpg": JPG, "photo.jpeg": JPG, "a.gif": bytes("GIF89a", [1, 0]), "a.webp": bytes("RIFF", [0, 0, 0, 0], "WEBP"),
  "old.doc": pad(bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), "cv.docx": zipWith("word/document.xml"), "t.xlsx": zipWith("xl/workbook.xml"),
  "t.odt": bytes([0x50, 0x4b, 0x03, 0x04], new Array(26).fill(0), "mimetype", "application/vnd.oasis.opendocument.text"), "t.rtf": bytes("{\\rtf1\\ansi"), "n.txt": bytes("hello\nworld\r\n"), "t.csv": bytes("a,b\n1,2\n"),
};

test("every allowed type is accepted when its first bytes agree, and the type that goes to Chatwoot is ours, not the browser's", () => {
  for (const [name, data] of Object.entries(OK)) {
    const res = checkFiles([{ name, bytes: data, type: "text/html" }]); // a claimed type is ignored on purpose
    assert.equal(res.error, undefined, name);
    assert.equal(res.files[0].mime, TYPES[extensionOf(name)].mime, name);
  }
  assert.deepEqual(Object.keys(OK).map(extensionOf).sort(), Object.keys(TYPES).sort().concat(["jpeg"].filter((e) => !(e in TYPES))).sort().filter((e, i, a) => a.indexOf(e) === i));
  assert.match(ACCEPT, /\.pdf/); assert.doesNotMatch(ACCEPT, /svg|html|exe|js|zip/);
});

test("a file whose bytes do not match its extension is refused: executable as pdf, html as png, text as jpg, empty zip as docx", () => {
  const exe = bytes("MZ", new Array(40).fill(0));
  const html = bytes("<!doctype html><script>alert(1)</script>");
  for (const [name, data] of [["cv.pdf", exe], ["shot.png", html], ["photo.jpg", bytes("just text")], ["cv.docx", bytes("PK", [3, 4], "nothing here")], ["cv.docx", zipWith("xl/workbook.xml")], ["a.png", JPG], ["t.odt", zipWith("word/document.xml")]]) {
    assert.deepEqual(checkFiles([{ name, bytes: data }]), { error: "file_content_mismatch" }, name);
  }
  assert.deepEqual(checkFiles([{ name: "macro.docx", bytes: zipWith("word/document.xml vbaProject.bin") }]), { error: "file_content_mismatch" });
});

test("types that can run or carry active content are not on the list, whatever their bytes are", () => {
  for (const name of ["x.svg", "x.html", "x.htm", "x.js", "x.exe", "x.zip", "x.docm", "x.xlsm", "x.php", "x.sh", "x.bat", "x.lnk", "x.jar", "x.apk", "noextension", "x.pdf.exe", ".pdf"]) {
    const res = checkFiles([{ name, bytes: PDF }]);
    assert.ok(["file_type_not_allowed"].includes(res.error) || name === ".pdf", name + " -> " + JSON.stringify(res));
  }
  // ".pdf" alone is a hidden file with no name: its name becomes "pdf" and it has no extension
  assert.deepEqual(checkFiles([{ name: ".pdf", bytes: PDF }]), { error: "file_type_not_allowed" });
});

test("limits: at most 5 files, 10 MB each, 20 MB together; an empty file is refused; the first problem is reported", () => {
  const file = (n = 1) => ({ name: "a.pdf", bytes: PDF });
  assert.equal(checkFiles(Array.from({ length: 5 }, file)).files.length, 5);
  assert.deepEqual(checkFiles(Array.from({ length: 6 }, file)), { error: "too_many_files" });
  const big = (size) => { const b = new Uint8Array(size); b.set(PDF); return b; };
  assert.equal(checkFiles([{ name: "a.pdf", bytes: big(LIMITS.fileBytes) }]).error, undefined);
  assert.deepEqual(checkFiles([{ name: "a.pdf", bytes: big(LIMITS.fileBytes + 1) }]), { error: "file_too_large" });
  assert.deepEqual(checkFiles([0, 1, 2].map(() => ({ name: "a.pdf", bytes: big(LIMITS.fileBytes) }))), { error: "files_too_large" });
  assert.deepEqual(checkFiles([{ name: "a.pdf", bytes: new Uint8Array(0) }]), { error: "file_empty" });
  assert.deepEqual(checkFiles([{ name: "a.pdf" }]), { error: "file_empty" });
  assert.deepEqual(checkFiles([{ name: "a.pdf", bytes: "text, not bytes" }]), { error: "file_empty" });
  assert.deepEqual(checkFiles([]), { files: [] });
  assert.deepEqual(checkFiles(undefined), { files: [] });
});

test("text files must really be text: a NUL or control byte in the first 8 KB makes it a different kind of file", () => {
  assert.equal(checkFiles([{ name: "a.txt", bytes: bytes("ok\ttab\n") }]).error, undefined);
  assert.deepEqual(checkFiles([{ name: "a.txt", bytes: bytes("MZ", [0, 0, 1]) }]), { error: "file_content_mismatch" });
  assert.deepEqual(checkFiles([{ name: "a.csv", bytes: bytes("a", [7], "b") }]), { error: "file_content_mismatch" });
});

test("a file name is made safe: no path, no direction-changing or control characters, no leading dot, limited length with its extension kept", () => {
  assert.equal(cleanFileName("../../etc/passwd.pdf"), "passwd.pdf");
  assert.equal(cleanFileName("C:\\Users\\me\\cv.pdf"), "cv.pdf");
  assert.equal(cleanFileName("evil\u202Egnp.exe"), "evilgnp.exe"); // the override character is gone, so it cannot make "exe" look like "png"
  assert.equal(cleanFileName("a\u0000b\r\nc.pdf"), "abc.pdf");
  assert.equal(cleanFileName("  ...hidden.pdf  "), "hidden.pdf");
  assert.equal(cleanFileName("<script>.pdf"), "_script_.pdf");
  assert.equal(cleanFileName("Резюме Иван Петров.pdf"), "Резюме Иван Петров.pdf"); // other alphabets are kept
  assert.equal(cleanFileName("\u202E\u200B"), "file"); assert.equal(cleanFileName(""), "file"); assert.equal(cleanFileName(undefined), "file");
  const long = cleanFileName("x".repeat(500) + ".pdf");
  assert.equal(long.length, LIMITS.nameMax); assert.ok(long.endsWith(".pdf"));
  assert.equal(extensionOf(cleanFileName("a.PDF")), "pdf");
});

test("a double extension is judged by the last one, and the cleaned name is what is stored", () => {
  assert.equal(checkFiles([{ name: "cv.exe.pdf", bytes: PDF }]).files[0].name, "cv.exe.pdf");
  assert.deepEqual(checkFiles([{ name: "cv.pdf.exe", bytes: PDF }]), { error: "file_type_not_allowed" });
  assert.deepEqual(checkFiles([{ name: "cv.pdf\u202Eexe", bytes: PDF }]), { error: "file_type_not_allowed" });
});

test("what comes back from Chatwoot is shown inline only for a raster picture whose bytes agree; everything else is a download of a neutral type", () => {
  assert.deepEqual(deliveryOf("a.png", PNG), { inline: true, contentType: "image/png" });
  assert.deepEqual(deliveryOf("a.jpg", JPG), { inline: true, contentType: "image/jpeg" });
  for (const [name, head] of [["a.png", bytes("<svg onload=alert(1)>")], ["a.svg", bytes("<svg>")], ["a.html", bytes("<html>")], ["a.pdf", PDF], ["a.docx", zipWith("word/")], ["a.exe", bytes("MZ")], ["a.png", undefined], ["a", PNG]]) {
    assert.deepEqual(deliveryOf(name, head), { inline: false, contentType: "application/octet-stream" }, name);
  }
});

test("the page is told name, size and whether it is a picture, never an address; the name comes from the end of the Chatwoot address", () => {
  const att = { id: 7, file_type: "image", file_size: 1234, data_url: "https://chat.example/rails/active_storage/blobs/redirect/abc/My%20shot.png", thumb_url: "https://chat.example/t" };
  assert.deepEqual(describe(att), { id: 7, name: "My shot.png", size: 1234, image: true });
  assert.deepEqual(describe({ id: 8, file_type: "file", file_size: -5, data_url: "https://chat.example/x/cv.pdf" }), { id: 8, name: "cv.pdf", size: 0, image: false });
  assert.equal(describe({ id: 9, file_type: "image", data_url: "https://chat.example/x/a.svg" }).image, false); // Chatwoot calls it an image, we do not show it as one
  assert.equal(nameFromUrl("not a url"), "file"); assert.equal(nameFromUrl("https://c/x/%E0%A4%A"), "file");
});

test("Content-Disposition keeps the real name in the RFC 5987 form and cannot be broken out of with quotes or semicolons", () => {
  assert.equal(dispositionHeader(false, "cv.pdf"), `attachment; filename="cv.pdf"; filename*=UTF-8''cv.pdf`);
  const header = dispositionHeader(true, 'a";b\\c Резюме (1).png');
  assert.equal(header.match(/"/g).length, 2, header); // the quoted part is one piece
  assert.doesNotMatch(/filename="([^"]*)"/.exec(header)[1], /["\\;]/);
  assert.match(header, /^inline; /);
  assert.match(header, /filename\*=UTF-8''a%22%3Bb%5Cc%20%D0%A0/);
});

test("the Worker only fetches an attachment from Chatwoot itself or from a host the operator listed, and only over https", () => {
  const origin = "https://support.example.com";
  assert.equal(allowedSource("https://support.example.com/rails/active_storage/x/a.pdf", origin), true);
  assert.equal(allowedSource("http://support.example.com/a.pdf", origin), false);
  assert.equal(allowedSource("https://evil.example.com/a.pdf", origin), false);
  assert.equal(allowedSource("https://support.example.com.evil.com/a.pdf", origin), false);
  assert.equal(allowedSource("https://user:pw@support.example.com/a.pdf", origin), false);
  assert.equal(allowedSource("https://169.254.169.254/latest/meta-data", origin), false);
  assert.equal(allowedSource("file:///etc/passwd", origin), false);
  assert.equal(allowedSource("//support.example.com/a.pdf", origin), false);
  assert.equal(allowedSource("https://files.s3.example.com/a.pdf", origin, "files.s3.example.com, other.example.org"), true);
  assert.equal(allowedSource("https://S3.example.com/a.pdf", origin, "files.s3.example.com"), false);
  assert.equal(allowedSource(undefined, origin), false);
});

test("a signed Chatwoot file path is always fetched from the configured Chatwoot, whatever host the address names; everything else is only allowed from a trusted host", () => {
  const origin = "https://support.example.com";
  const path = "/rails/active_storage/blobs/redirect/abc/cv.pdf?x=1";
  assert.equal(resolveSource("https://old-name.example.org" + path, origin), "https://support.example.com" + path); // FRONTEND_URL left at an old domain
  assert.equal(resolveSource("http://support.example.com" + path, origin), "https://support.example.com" + path);   // an http address is fetched over https
  assert.equal(resolveSource("https://evil.example.net" + path, origin), "https://support.example.com" + path);     // the host is ignored, so nothing is ever fetched from it
  assert.equal(resolveSource("https://support.example.com/files/a.pdf", origin), "https://support.example.com/files/a.pdf");
  assert.equal(resolveSource("https://evil.example.net/files/a.pdf", origin), null);
  assert.equal(resolveSource("https://evil.example.net/rails/active_storage/../../admin", origin), null);          // dot segments are resolved before the path is judged
  assert.equal(resolveSource("https://evil.example.net/rails/active_storage/%2e%2e/%2e%2e/admin", origin), null);
  assert.equal(resolveSource("https://evil.example.net/rails/activestorage/x", origin), null);
  assert.equal(resolveSource("https://u:p@evil.example.net" + path, origin), null);
  for (const bad of ["file:///rails/active_storage/x", "ftp://h/rails/active_storage/x", "javascript:alert(1)", "data:text/html,x", "//h" + path, "", undefined, null]) assert.equal(resolveSource(bad, origin), null, String(bad));
  assert.equal(resolveSource("https://files.s3.example.com/a.pdf", origin, "files.s3.example.com"), "https://files.s3.example.com/a.pdf");
});

test("an hour's upload budget: counted per upload, old uploads fall out after an hour, one big upload cannot slip past, the operator can change the size", () => {
  const MB = 1024 * 1024, t0 = 1_000_000_000_000;
  let history = [];
  for (let i = 0; i < 5; i += 1) { const r = chargeUpload(history, t0 + i * 1000, 20 * MB, 100 * MB); assert.equal(r.ok, true); history = r.history; }
  const refused = chargeUpload(history, t0 + 10_000, 1, 100 * MB);
  assert.equal(refused.ok, false); assert.equal(refused.history.length, 5); // a refusal records nothing
  assert.equal(chargeUpload(history, t0 + 3600 * 1000 + 500, 20 * MB, 100 * MB).ok, true); // the first upload is older than an hour
  assert.equal(chargeUpload([], t0, 101 * MB, 100 * MB).ok, false);
  assert.equal(hourlyBytes({}), HOURLY_BYTES); assert.equal(hourlyBytes({ ATTACHMENT_HOURLY_MB: "5" }), 5 * MB);
  for (const bad of ["0", "-3", "abc", "", undefined]) assert.equal(hourlyBytes({ ATTACHMENT_HOURLY_MB: bad }), HOURLY_BYTES, String(bad));
});

test("a hostile file name cannot burn processor time: names of hundreds of thousands of dots, spaces or mixed characters are cleaned at once and keep their extension", () => {
  for (const name of ["a" + ".".repeat(200_000) + "b.pdf", "a" + " ".repeat(200_000) + "b.pdf", "a. ".repeat(350_000) + "x.pdf", "\u202E".repeat(300_000) + "cv.pdf", "é".repeat(500_000) + ".pdf"]) {
    const started = Date.now();
    const clean = cleanFileName(name);
    assert.ok(Date.now() - started < 100, `took ${Date.now() - started} ms`);
    assert.ok(clean.length <= LIMITS.nameMax && clean.endsWith(".pdf"), clean.slice(-20));
  }
  const long = checkFiles([{ name: "x".repeat(100_000) + ".pdf", bytes: PDF }]);
  assert.equal(long.files[0].name.length, LIMITS.nameMax);
});

test("the daily budget: counted per UTC day, a refusal records nothing, a new day starts again, the operator can change it", () => {
  const MB = 1024 * 1024, noon = Date.parse("2026-12-07T12:00:00Z");
  let record;
  for (let i = 0; i < 3; i += 1) { const r = chargeDaily(record, noon + i * 60000, 100 * MB, 300 * MB); assert.equal(r.ok, true); record = r.record; }
  assert.deepEqual(record, { day: "2026-12-07", bytes: 300 * MB });
  const refused = chargeDaily(record, noon + 3600_000, 1, 300 * MB);
  assert.equal(refused.ok, false); assert.deepEqual(refused.record, record);
  assert.equal(chargeDaily(record, Date.parse("2026-12-08T00:00:01Z"), 100 * MB, 300 * MB).ok, true);   // the next UTC day
  assert.equal(chargeDaily(undefined, noon, 301 * MB, 300 * MB).ok, false);
  assert.equal(chargeDaily({ day: "2026-12-07", bytes: "x" }, noon, 1, 300 * MB).ok, true);              // a damaged record is not trusted
  assert.equal(dailyBytes({}), DAILY_BYTES); assert.equal(dailyBytes({ ATTACHMENT_DAILY_MB: "50" }), 50 * MB);
  for (const bad of ["0", "-1", "abc", "", undefined]) assert.equal(dailyBytes({ ATTACHMENT_DAILY_MB: bad }), DAILY_BYTES, String(bad));
});
