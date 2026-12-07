// Chatwoot releases this code has been checked against (docs/chatwoot-compat.json, docs/COMPATIBILITY.md). The weekly run logs the running Chatwoot's version and whether it is on the list.
export const VERIFIED_CHATWOOT = Object.freeze(["4.20.1", "4.20.3"]);
export const isVerified = (version) => VERIFIED_CHATWOOT.includes(String(version ?? "").trim());
// GET {chatwoot}/api answers { version }. Never throws.
export async function chatwootVersion(origin, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(String(origin).replace(/\/+$/, "") + "/api", { signal: AbortSignal.timeout(10000) });
    const data = response.ok ? await response.json() : null;
    return typeof data?.version === "string" ? data.version : null;
  } catch { return null; }
}
