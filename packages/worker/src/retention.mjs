// Retention: resolved conversations that have been idle for N months are deleted with their messages and files (Chatwoot never removes files by itself).
// Used by the scheduled run of the Worker and by scripts/prune-resolved.mjs. Off unless RETENTION_MONTHS is set.
export const DAY = 86400;

// conversations: rows of Chatwoot's list answer. Returns the rows that may be deleted, oldest first.
export function selectExpired(conversations, { inboxId, months, now, keepLabel = "keep" }) {
  if (!Number.isInteger(inboxId) || inboxId <= 0) throw new Error("inbox is required");
  if (!Number.isFinite(months) || months < 1) throw new Error("months must be at least 1");
  const cutoff = Math.floor(now / 1000) - Math.round(months * 30.4375 * DAY);
  return (conversations ?? [])
    .filter((c) => c && c.status === "resolved" && Number(c.inbox_id) === inboxId && Number.isFinite(c.last_activity_at) && c.last_activity_at > 0 && c.last_activity_at < cutoff
      && !(Array.isArray(c.labels) && c.labels.includes(keepLabel)))
    .sort((a, b) => a.last_activity_at - b.last_activity_at);
}

// RETENTION_MONTHS: a number of months, 1 or more. Anything else (including unset) means retention is off.
export const retentionMonths = (env) => { const n = Number(env?.RETENTION_MONTHS); return Number.isFinite(n) && n >= 1 ? n : null; };

// One run. env: CHATWOOT_BASE_URL, CHATWOOT_ACCOUNT_ID, CHATWOOT_APPLICATION_TOKEN, FULL_PAGE_INBOX_ID, RETENTION_MONTHS, optional RETENTION_MAX (default 100, at most 500 a run),
// RETENTION_DRY_RUN ("1": only report), RETENTION_KEEP_LABEL (default "keep"). Never throws: the result says what happened.
export async function runRetention(env, { fetchImpl = fetch, now = Date.now(), pause = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const months = retentionMonths(env);
  if (months === null) return { ran: false, reason: "off" };
  const inboxId = Number(env.FULL_PAGE_INBOX_ID);
  if (!Number.isInteger(inboxId) || inboxId <= 0) return { ran: false, reason: "no_inbox" };
  const max = Math.min(500, Math.max(1, Math.floor(Number(env.RETENTION_MAX) || 100)));
  const base = `${String(env.CHATWOOT_BASE_URL).replace(/\/+$/, "")}/api/v1/accounts/${String(env.CHATWOOT_ACCOUNT_ID)}`;
  const call = async (method, path) => {
    const response = await fetchImpl(base + path, { method, headers: { api_access_token: env.CHATWOOT_APPLICATION_TOKEN }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`${method} ${path.split("?")[0]} ${response.status}`);
    return response.status === 204 ? null : response.json().catch(() => null);
  };
  const dry = String(env.RETENTION_DRY_RUN ?? "") === "1";
  try {
    const found = [];
    for (let page = 1; page <= 200 && found.length < max; page += 1) {
      const rows = (await call("GET", `/conversations?status=resolved&inbox_id=${inboxId}&page=${page}`))?.data?.payload ?? [];
      if (!rows.length) break;
      found.push(...selectExpired(rows, { inboxId, months, now, keepLabel: env.RETENTION_KEEP_LABEL || "keep" }));
    }
    const chosen = [...new Map(found.map((c) => [c.id, c])).values()].sort((a, b) => a.last_activity_at - b.last_activity_at).slice(0, max);
    if (dry) return { ran: true, dryRun: true, months, found: chosen.length, deleted: 0, ids: chosen.map((c) => c.id) };
    let deleted = 0;
    for (const c of chosen) { await call("DELETE", `/conversations/${c.id}`); deleted += 1; await pause(250); }
    return { ran: true, dryRun: false, months, found: chosen.length, deleted };
  } catch (error) {
    return { ran: true, error: String(error?.message ?? error) };
  }
}
