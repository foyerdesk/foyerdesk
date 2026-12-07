// A small stand-in for the Worker, following the same contract (see docs/UI_PLAN.md and the Worker routes).
export const row = (id, over = {}) => ({ id, subject: `Topic ${id}`, status: "Open", tab: "open", preview: `Preview ${id}`, at: 1795500000 + id, unread: false, ...over });
const msg = (id, direction, text, at = 1795500000 + id * 60) => ({ id, direction, text, at, author: direction === "support" ? "Stan" : null, attachments: [] });

export async function mockApi(page, { signedIn = true, topics = [row(1)], messages = {}, account = { name: "Alex Example", email: "alex@example.com", provider: "google", picture: null }, attachments = null } = {}) {
  const st = { signedIn, topics, messages, account, attachments, uploads: [], notImages: new Set(), filesFault: null, calls: [], posts: [], sockets: [], logout: 0, createFault: null, seenOnOpen: true };
  const find = (id) => st.topics.find((x) => x.id === id);
  await page.routeWebSocket(/\/api\/support\/stream/, (ws) => {
    const entry = { send: (m) => ws.send(m), close: () => ws.close(), closed: false, pings: 0 };
    ws.onMessage((m) => { if (m === "ping") entry.pings += 1; }); ws.onClose(() => { entry.closed = true; });
    st.sockets.push(entry);
  });
  await page.route("**/api/auth/logout", async (route) => { st.logout += 1; st.signedIn = false; await route.fulfill({ status: 204 }); });
  await page.route("**/api/support/**", async (route) => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname.replace("/api/support", "");
    st.calls.push(req.method() + " " + path + url.search);
    if (!st.signedIn) return route.fulfill({ status: 401, json: { error: "sign_in_required" } });
    if (path === "/session") return route.fulfill({ json: { account: st.account, attachments: st.attachments } });
    const dl = /^\/topics\/(\d+)\/messages\/(\d+)\/attachments\/(\d+)$/.exec(path);
    if (dl && req.method() === "GET") { // the Worker's answer: a picture inline, anything else a download of a neutral type
      const image = !st.notImages.has(Number(dl[3])) && (st.messages[Number(dl[1])] ?? []).some((m) => m.id === Number(dl[2]) && (m.attachments ?? []).some((a) => a.id === Number(dl[3]) && a.image));
      return route.fulfill(image ? { status: 200, contentType: "image/png", body: PIXEL } : { status: 200, contentType: "application/octet-stream", headers: { "Content-Disposition": "attachment" }, body: Buffer.from("file") });
    }
    if (path === "/topics" && req.method() === "GET") {
      const tab = url.searchParams.get("tab"), page_ = Number(url.searchParams.get("page"));
      const all = st.topics.filter((x) => tab === "all" || (tab === "resolved") === (x.status === "Resolved")).sort((a, b) => b.at - a.at);
      return route.fulfill({ json: { topics: all.slice((page_ - 1) * 25, page_ * 25), page: page_, pages: Math.max(1, Math.ceil(all.length / 25)), total: all.length } });
    }
    if (path === "/topics" && req.method() === "POST") {
      const form = await formOf(req); const body = form ? form.fields : req.postDataJSON(); st.posts.push({ path, body, files: form?.files });
      if (st.createFault === "lost") { st.createFault = null; if (!st.created) { st.created = body.requestId; st.topics.push(row(900, { subject: body.subject ?? body.message.split("\n")[0] })); } return route.fulfill({ status: 503, json: { error: "unconfirmed" } }); }
      if (st.createFault === "limit") return route.fulfill({ status: 429, json: { error: "too_many_open_topics" } });
      if (st.created === body.requestId) return route.fulfill({ status: 200, json: { id: 900 } });
      const id = 900; st.topics.push(row(id, { subject: body.subject ?? body.message.split("\n")[0] })); st.messages[id] = [msg(1, "visitor", body.message)];
      if (form?.files.length && st.filesFault !== "create") st.messages[id].push({ ...msg(2, "visitor", ""), attachments: attachmentsOf(form.files, 1) });
      return route.fulfill({ status: 201, json: st.filesFault === "create" ? { id, filesFailed: true } : { id } });
    }
    const m = /^\/topics\/(\d+)\/(messages|resolve|reopen|rating)$/.exec(path);
    if (m) {
      const id = Number(m[1]), topic = find(id);
      if (!topic) return route.fulfill({ status: 404, json: { error: "topic_not_found" } });
      const actions = () => (topic.status === "Resolved" ? ["reply", "reopen"] : ["reply", "resolve"]);
      if (m[2] === "messages" && req.method() === "GET") {
        const list = st.messages[id] ?? []; const after = url.searchParams.get("after"), before = url.searchParams.get("before");
        let out = list;
        if (after) out = list.filter((x) => x.id > Number(after)); else if (before) out = list.filter((x) => x.id < Number(before)).slice(-20); else out = list.slice(-20);
        if (st.seenOnOpen && !after) topic.unread = false;
        return route.fulfill({ json: { messages: out, hasMore: !after && (before ? list.filter((x) => x.id < Number(before)).length > 20 : list.length > 20), topic: { id, subject: topic.subject, status: topic.status, actions: actions(), ...(topic.rating && topic.status === "Resolved" ? { rating: topic.rating } : {}) } } });
      }
      if (m[2] === "messages") {
        const form = await formOf(req); const b = form ? form.fields : req.postDataJSON(); st.posts.push({ path, body: b, files: form?.files });
        if (st.filesFault) { const code = st.filesFault; st.filesFault = null; return route.fulfill({ status: code === "type" ? 415 : 422, json: { error: code === "type" ? "file_type_not_allowed" : "attachment_rejected" } }); }
        const next = (st.messages[id]?.length ?? 0) + 1;
        (st.messages[id] ??= []).push({ ...msg(next, "visitor", b.message), attachments: attachmentsOf(form?.files ?? [], next) });
        return route.fulfill({ json: { accepted: true } });
      }
      if (m[2] === "rating" && req.method() === "POST") {
        const body = req.postDataJSON(); st.posts.push({ path, body });
        if (st.ratingFault) { const code = st.ratingFault; st.ratingFault = null; return route.fulfill({ status: code === "rating_locked" ? 409 : 400, json: { error: code } }); }
        topic.rating = { value: body.rating, feedback: body.feedback ?? "", locked: false };
        return route.fulfill({ json: { rating: topic.rating } });
      }
      if (m[2] === "resolve") { topic.status = "Resolved"; topic.tab = "resolved"; return route.fulfill({ json: { status: "Resolved", actions: actions() } }); }
      if (m[2] === "reopen") { topic.status = "Open"; topic.tab = "open"; return route.fulfill({ json: { status: "Open", actions: actions() } }); }
    }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return st;
}
export { msg };

// The person's block is one button with a menu (as the Chatwoot sidebar profile): open it before using what is inside.
export const openAccountMenu = async (page) => { const b = page.getByTestId("account-menu-button"); if ((await b.getAttribute("aria-expanded")) !== "true") await b.click(); };

// A 1 x 1 PNG, so a "picture" really is one.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
// A multipart request as the Worker would read it: the fields and the files (name, size), without keeping the bytes.
async function formOf(req) {
  const type = req.headers()["content-type"] ?? "";
  if (!type.startsWith("multipart/form-data")) return null;
  const data = await new Response(req.postDataBuffer(), { headers: { "content-type": type } }).formData();
  const fields = {}, files = [];
  for (const [key, value] of data.entries()) { if (typeof value === "string") fields[key] = value; else files.push({ name: value.name, size: value.size, type: value.type }); }
  return { fields, files };
}
let attachmentSeq = 700;
const attachmentsOf = (files, messageId) => files.map((f) => ({ id: ++attachmentSeq, name: f.name, size: f.size, image: /\.(png|jpe?g|gif|webp)$/i.test(f.name) }));
export const LIMITS = { files: 5, fileBytes: 10 * 1024 * 1024, totalBytes: 20 * 1024 * 1024, accept: ".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.odt,.rtf,.txt,.csv,.xlsx" };
