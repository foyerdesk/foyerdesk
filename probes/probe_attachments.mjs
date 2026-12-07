// Proves, against a real Chatwoot, the facts the attachment feature relies on (docs/CHATWOOT_FACTS.md row 11). Creates a throwaway contact and conversation
// in the given inbox and deletes both at the end (also when a check fails). Prints facts only, never the token.
//   CHATWOOT_BASE_URL=https://support.example.com CHATWOOT_ACCOUNT_ID=1 CHATWOOT_INBOX_ID=5 CHATWOOT_TOKEN_FILE=~/token node probes/probe_attachments.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const env = (name) => { const v = process.env[name]; if (!v) throw new Error("set " + name); return v; };
const base = env("CHATWOOT_BASE_URL").replace(/\/+$/, ""), account = env("CHATWOOT_ACCOUNT_ID"), inbox = Number(env("CHATWOOT_INBOX_ID"));
const token = readFileSync(env("CHATWOOT_TOKEN_FILE").replace(/^~/, homedir()), "utf8").trim();
const api = `${base}/api/v1/accounts/${account}`;
const call = async (path, init = {}) => {
  const res = await fetch(api + path, { ...init, headers: { api_access_token: token, "User-Agent": "Mozilla/5.0", ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}) } });
  const text = await res.text();
  return { status: res.status, body: text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null };
};
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const pdf = Buffer.from("%PDF-1.7\n% probe\n");
const facts = {};
let contactId, conversationId;
try {
  const contact = await call("/contacts", { method: "POST", body: JSON.stringify({ inbox_id: inbox, name: "probe attachments (delete me)", identifier: "probe-attachments-" + Date.now() }) });
  assert.equal(contact.status, 200, "create contact");
  contactId = contact.body.payload.contact.id;
  const sourceId = contact.body.payload.contact_inbox.source_id;
  const conversation = await call("/conversations", { method: "POST", body: JSON.stringify({ inbox_id: inbox, contact_id: contactId, source_id: sourceId, status: "open", message: { content: "probe: first text" } }) });
  assert.equal(conversation.status, 200, "create conversation");
  conversationId = conversation.body.id;

  const form = new FormData();
  form.set("message_type", "incoming"); form.set("private", "false"); form.set("content", "probe: text with files");
  form.set("content_attributes", JSON.stringify({ foyerdesk_request_id: "probe-1" }));
  form.append("attachments[]", new File([png], "shot.png", { type: "image/png" }));
  form.append("attachments[]", new File([pdf], "My CV.pdf", { type: "application/pdf" }));
  const sent = await call(`/conversations/${conversationId}/messages`, { method: "POST", body: form });
  facts.multipartStatus = sent.status;
  assert.equal(sent.status, 200, "multipart message accepted: " + JSON.stringify(sent.body).slice(0, 200));
  facts.contentAttributesAsJsonString = sent.body.content_attributes?.foyerdesk_request_id === "probe-1";
  assert.equal(facts.contentAttributesAsJsonString, true, "content_attributes sent as a JSON string must be stored as an object");
  assert.equal(sent.body.attachments.length, 2);
  const [a1, a2] = sent.body.attachments;
  facts.attachmentKeys = Object.keys(a1).sort();
  facts.fileTypes = [a1.file_type, a2.file_type];
  facts.fileSizes = [a1.file_size, a2.file_size];
  facts.dataUrlEndsWithFileName = [decodeURIComponent(new URL(a1.data_url).pathname.split("/").pop()), decodeURIComponent(new URL(a2.data_url).pathname.split("/").pop())];
  facts.dataUrlSameOrigin = new URL(a1.data_url).origin === new URL(base).origin;
  assert.deepEqual(facts.dataUrlEndsWithFileName, ["shot.png", "My CV.pdf"]);

  const only = new FormData();
  only.set("message_type", "incoming"); only.set("private", "false"); only.set("content", "");
  only.set("content_attributes", JSON.stringify({ foyerdesk_request_id: "probe-2-files" }));
  only.append("attachments[]", new File([pdf], "only.pdf", { type: "application/pdf" }));
  const filesOnly = await call(`/conversations/${conversationId}/messages`, { method: "POST", body: only });
  facts.filesOnlyStatus = filesOnly.status; facts.filesOnlyContent = filesOnly.body?.content;
  assert.equal(filesOnly.status, 200, "a message of files only is accepted");

  const one = await call(`/conversations/${conversationId}/messages?after=${filesOnly.body.id - 1}&before=${filesOnly.body.id + 1}`);
  facts.betweenIds = one.body.payload.map((m) => m.id).sort((x, y) => x - y);
  assert.ok(facts.betweenIds.includes(filesOnly.body.id) && facts.betweenIds.length <= 2, "after=id-1&before=id+1 returns this message (and at most its predecessor)");
  assert.ok(one.body.payload.find((m) => m.id === filesOnly.body.id).attachments.length === 1);

  // The list of topics is built from the filter answer: does the newest message there carry its attachments (for the preview "name of the file")?
  const filter = await call("/conversations/filter?page=1", { method: "POST", body: JSON.stringify({ payload: [
    { attribute_key: "contact_id", filter_operator: "equal_to", values: [contactId], query_operator: "AND" }, { attribute_key: "inbox_id", filter_operator: "equal_to", values: [inbox], query_operator: null }] }) });
  const row = filter.body.payload?.[0];
  facts.filterLastMessageAttachments = row?.messages?.at(-1)?.attachments?.length ?? null;
  facts.filterLastNonActivityAttachments = row?.last_non_activity_message?.attachments?.length ?? null;
  const blob = await fetch(a1.data_url, { redirect: "manual" }); // no token, as the Worker does
  facts.blobFirstStatus = blob.status; facts.blobRedirectsTo = blob.headers.get("location") ? new URL(blob.headers.get("location"), a1.data_url).origin === new URL(base).origin ? "same origin" : new URL(blob.headers.get("location"), a1.data_url).origin : null;
  let target = a1.data_url, res = blob, hops = 0;
  while ([301, 302, 303, 307, 308].includes(res.status) && hops < 4) { target = new URL(res.headers.get("location"), target).href; res = await fetch(target, { redirect: "manual" }); hops += 1; }
  facts.blobHops = hops; facts.blobFinalStatus = res.status; facts.blobContentType = res.headers.get("content-type");
  assert.equal(res.status, 200, "the file is fetched without a token");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), png);
  console.log(JSON.stringify({ status: "PASS", facts }, null, 2));
} catch (error) {
  console.log(JSON.stringify({ status: "FAIL", error: String(error?.message ?? error), facts }, null, 2));
  process.exitCode = 1;
} finally {
  if (conversationId) facts.deletedConversation = (await call(`/conversations/${conversationId}`, { method: "DELETE" })).status;
  if (contactId) facts.deletedContact = (await call(`/contacts/${contactId}`, { method: "DELETE" })).status;
  console.error("cleanup:", JSON.stringify({ conversation: facts.deletedConversation, contact: facts.deletedContact }));
}
