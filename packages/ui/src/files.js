// Attaching files: the tray of chosen files (chips, the picker, drag and drop, paste) and how a file inside a message is shown.
// The browser checks count, size and extension only to save a trip; the Worker decides by the bytes of the file.
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";

export const formatSize = (bytes) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
const extensionOf = (name) => (/\.([A-Za-z0-9]{1,8})$/.exec(String(name))?.[1] ?? "").toLowerCase();

// limits: { files, fileBytes, totalBytes, accept } as the session tells. labelled: a button with the words "Attach files" (the new topic form), else an icon inside the reply box.
export function createTray({ t, limits, labelled = false, onChange = () => {} }) {
  const picked = [];
  const allowed = new Set(String(limits.accept).split(",").map((x) => x.replace(/^\./, "").trim()).filter(Boolean));
  const input = h("input", { type: "file", multiple: true, accept: limits.accept, class: "fd-file-input", tabindex: "-1", "aria-hidden": "true", "data-testid": "file-input" });
  const error = h("p", { class: "fd-error fd-small", role: "alert", hidden: true, "data-testid": "file-error" });
  const list = h("ul", { class: "fd-chips", "aria-label": t("attachedFiles"), hidden: true, "data-testid": "file-chips" });
  // What is accepted, said before the customer picks anything (the Worker's limits come with the session).
  const labelOf = (ext) => ({ pdf: "PDF", png: "PNG", jpg: "JPG", gif: "GIF", webp: "WebP", doc: "DOC", docx: "DOCX", odt: "ODT", rtf: "RTF", txt: "TXT", csv: "CSV", xlsx: "XLSX" })[ext] ?? ext.toUpperCase();
  const kinds = [...new Set([...allowed].map((ext) => (ext === "jpeg" ? "jpg" : ext)))].map(labelOf).join(", ");
  const rulesText = t("fileRules", { files: limits.files, size: formatSize(limits.fileBytes).replace(".0", ""), types: kinds });
  const rules = h("p", { class: "fd-muted fd-small fd-file-rules", "data-testid": "file-rules", text: rulesText });
  const button = h("button", { type: "button", class: labelled ? "fd-btn fd-ghost fd-attach-labelled" : "fd-attach", "data-testid": "attach", "aria-label": t("attach"), title: t("attach") + ". " + rulesText, onclick: () => input.click() },
    icon("paperclip", 20), labelled ? h("span", { text: t("attach") }) : null);
  const signature = () => picked.map((f) => [f.name, f.size, f.lastModified].join(":")).join("|");
  function render() {
    clear(list).hidden = picked.length === 0;
    picked.forEach((file, index) => list.append(h("li", { class: "fd-file-chip", "data-testid": "file-chip" },
      icon("file", 16), h("span", { class: "fd-file-name", text: file.name }), h("span", { class: "fd-muted fd-small fd-file-size", text: formatSize(file.size) }),
      h("button", { type: "button", class: "fd-chip-remove", "data-testid": "file-remove", "aria-label": t("removeFile", { name: file.name }), onclick: () => { picked.splice(index, 1); show(null); render(); button.focus(); } }, icon("x", 14)))));
    onChange();
  }
  function show(code) { error.hidden = !code; error.textContent = code ? t("err_" + code) : ""; }
  function add(candidates) {
    let problem = null;
    for (const file of candidates) {
      if (picked.some((x) => x.name === file.name && x.size === file.size && x.lastModified === file.lastModified)) continue; // the same file chosen twice
      if (picked.length >= limits.files) { problem = "too_many_files"; break; }
      if (!allowed.has(extensionOf(file.name))) { problem = "file_type_not_allowed"; continue; }
      if (file.size === 0) { problem = "file_empty"; continue; }
      if (file.size > limits.fileBytes) { problem = "file_too_large"; continue; }
      if (picked.reduce((n, x) => n + x.size, 0) + file.size > limits.totalBytes) { problem = "files_too_large"; continue; }
      picked.push(file);
    }
    show(problem); render();
  }
  input.addEventListener("change", () => { add([...input.files]); input.value = ""; });
  return {
    button, input, list, error, rules, add, signature, show,
    get files() { return [...picked]; },
    clear() { picked.length = 0; show(null); render(); },
    // Pictures pasted from the clipboard (a screenshot) join the tray; pasted text is left to the browser.
    bindPaste(field) { field.addEventListener("paste", (event) => { const data = event.clipboardData; if (data?.files?.length && !data.getData("text/plain")) { event.preventDefault(); add([...data.files]); } }); },
    // Files dropped on the form join the tray.
    bindDrop(area) {
      const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes("Files");
      area.addEventListener("dragover", (event) => { if (hasFiles(event)) { event.preventDefault(); area.classList.add("fd-dragging"); } });
      area.addEventListener("dragleave", (event) => { if (!area.contains(event.relatedTarget)) area.classList.remove("fd-dragging"); });
      area.addEventListener("drop", (event) => { if (!hasFiles(event)) return; event.preventDefault(); area.classList.remove("fd-dragging"); add([...event.dataTransfer.files]); });
    },
  };
}

// A file inside a message: a picture that can be shown is a thumbnail that opens full size; anything else (and a picture that turns out not to be one) is a download link.
export function attachmentEl({ t, url, attachment }) {
  const link = () => h("a", { class: "fd-file-link", href: url, download: attachment.name, "data-testid": "attachment", title: t("download", { name: attachment.name }) },
    icon("file", 16), h("span", { class: "fd-file-name", text: attachment.name }), attachment.size ? h("span", { class: "fd-file-size", text: formatSize(attachment.size) }) : null);
  if (!attachment.image) return link();
  const img = h("img", { class: "fd-thumb", src: url, alt: attachment.name, loading: "lazy", "data-testid": "attachment-image" });
  const wrap = h("a", { class: "fd-thumb-link", href: url, target: "_blank", rel: "noopener", "data-testid": "attachment" }, img);
  img.addEventListener("error", () => wrap.replaceWith(link()), { once: true }); // the Worker refuses to show it as a picture: offer the file instead of a broken image
  return wrap;
}
