# Attachments

A customer can send files with a message (a CV, a screenshot) and see the files the team sends back. Off by default: the site owner switches it on with `ATTACHMENTS=1` on the Worker.

## What is accepted

Up to **5 files** per message, **10 MB** each, **20 MB** together, an hourly budget per customer (default **100 MB**, `ATTACHMENT_HOURLY_MB`) and a daily budget per customer (default **300 MB** per UTC day, `ATTACHMENT_DAILY_MB`). A refused upload says which budget is used up (`upload_limit`, `upload_daily_limit`); text messages are never limited by them.

PDF, PNG, JPG/JPEG, GIF, WebP, DOC, DOCX, ODT, RTF, TXT, CSV, XLSX. Not accepted, whatever the bytes are: SVG, HTML, scripts, executables, archives, macro-enabled Office files (`.docm`, `.xlsm`), anything without an extension.

## How a file is judged

The browser checks count, size and extension only to save a trip. The Worker decides, and it decides by the **first bytes of the file**, never by the name or by the type the browser claims (`src/attachments.mjs`):

| What it claims | What is checked |
|---|---|
| `.pdf` | starts with `%PDF-` |
| `.png`, `.jpg`, `.gif`, `.webp` | the signature of that picture format |
| `.doc` | the OLE signature |
| `.docx`, `.xlsx` | a zip that names `word/` (or `xl/`) and carries no `vbaProject.bin` |
| `.odt` | a zip whose first entry is the ODF `mimetype` |
| `.rtf` | starts with `{\rtf` |
| `.txt`, `.csv` | no NUL and no control byte in the first 8 KB |

An executable named `.pdf`, HTML named `.jpg`, a text named `.png` is refused with `file_content_mismatch`. The type sent on to Chatwoot is ours (decided from the bytes), not the browser's. The name is cleaned: no path, no control or direction-changing characters (`evil\u202Egnp.exe` cannot pass for a picture), no leading dot, at most 100 characters.

## How it goes

* **Sending.** A message with files is a `multipart/form-data` request to `POST /api/support/topics/{id}/messages` (or `POST /api/support/topics` for a new topic) with `requestId`, `message`, optional `subject`, and parts named `files`. A message of files only is allowed. The body is read with a hard ceiling (20 MB plus framing), sizes are checked before the bytes are read, then the owner of the topic is checked, then the files are sent to Chatwoot as one message with the request marker. The same request id with the same files is written once (also when the answer was lost); with other files it is a conflict.
* **New topic.** Chatwoot cannot take files when it creates a conversation, so the topic is created with its text and the files follow as a second message. If the second step fails the topic exists, the answer says `filesFailed`, and the page tells the customer to attach the files again; the retry with the same request id delivers them once.
* **Showing.** The page is told name, size and whether it may be a picture for each file, **never an address**. A picture shows as a thumbnail; if the Worker will not show it as one, the page falls back to a download link.
* **Downloading.** `GET /api/support/topics/{id}/messages/{messageId}/attachments/{attachmentId}`. The Worker checks that the topic is the customer's, reads that one message, requires that it is visible to the customer (not a private note, not a system line) and that the attachment is in it, and only then fetches the file. Anything else is the same `404` as a missing file.

## What comes back from the team is not trusted

An operator can attach anything. A file is shown inline only when its extension is a raster picture **and** its first bytes agree; everything else is sent as `application/octet-stream` with `Content-Disposition: attachment`. Every file response carries `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer` and `Cache-Control: private`.

## Where the Worker fetches a file from

One Chatwoot may serve several projects under several host names (the Artanovskaya Chatwoot answers on `support.artanovskaya.com` and on `support.lavatti.com`: the same server). Chatwoot's `FRONTEND_URL` can name only one of them, so the file addresses and the links in its e-mails name that one. That is expected, not a mistake to fix. The part that matters, `/rails/active_storage/...`, is signed and independent of the host, so such a path is **always fetched from the configured `CHATWOOT_BASE_URL`**, whatever host the address names; a redirect is followed (at most 3) under the same rule. Any other address is fetched only from Chatwoot itself or a host listed in `ATTACHMENT_HOSTS` (comma-separated, for object storage such as S3), always over https. The Chatwoot token is never sent to a file address.

## Settings

| Variable | Meaning |
|---|---|
| `ATTACHMENTS` | `1` switches files on. Off: no upload, no download, a message of files only is invisible. The session answer tells the page (`attachments` with the limits, or `null`). |
| `ATTACHMENT_HOSTS` | Extra https hosts a file may come from (object storage). Empty by default. |
| `ATTACHMENT_HOURLY_MB` | Bytes a customer may upload an hour, in MB. Default 100. Kept in memory. |
| `RETENTION_MONTHS` | Delete resolved conversations idle for this many months (1 or more), weekly. Unset: off. Also `RETENTION_MAX`, `RETENTION_KEEP_LABEL`, `RETENTION_DRY_RUN`. |
| `ATTACHMENT_DAILY_MB` | Bytes a customer may upload in a UTC day, in MB. Default 300. Kept in the customer's object storage (one record), so a restart does not reset it. |

## Tests

`packages/worker/test/attachments.test.mjs` (rules, names, limits, budget, source address), `acceptance.mjs` (the Worker against a simulated Chatwoot: upload, idempotency, refusals, other customers, operator files, redirects and hosts, budget, files off), `packages/ui/test/attachments.spec.mjs` (the page), and `probes/probe_attachments.mjs` (the facts above against a real Chatwoot; it creates a throwaway contact and conversation and deletes both).

## What the customer is told

Before anything is chosen the page says what is accepted, under the reply box and in the new topic form: "Up to 5 files, 10 MB each: PDF, PNG, JPG, GIF, WebP, DOC, DOCX, ODT, RTF, TXT, CSV, XLSX." The paperclip carries the same text as its tooltip. The numbers and the types come from the session answer, so a site with other limits shows its own. A file that is refused is explained by name of the reason (wrong type, too big, too many, too much together, empty, does not look like its type, hourly limit).

## Risks, volume and clean-up (checked 2026-12-07)

| Question | Answer |
|---|---|
| Does a virus get through? | A file is never opened, run or rendered by the portal. It is stored by Chatwoot and the customer's own files are served back to the same customer only, as a download of a neutral type (a picture only after its bytes are checked). Executables, scripts, SVG/HTML and macro Office files are refused by the byte check. **There is no antivirus scan.** An operator who opens a customer's PDF or Office file in the Chatwoot dashboard opens it on their own computer: that is where a scan matters. |
| Where do files live? | In Chatwoot's Active Storage. On the Artanovskaya Chatwoot this is a local folder on the NAS (`/share/Docker/Chatwoot/storage`, 2.8 MB used on 2026-12-07; the volume has about 12 TB free). Chatwoot's own ceiling per file is 40 MB (`MAXIMUM_FILE_UPLOAD_SIZE`); the portal's is 10 MB. |
| What limits a flood? | Sign-in is required (no anonymous upload). Per customer: 5 files, 10 MB each, 20 MB per message, 30 writes a minute, 100 MB an hour (kept in the memory of that customer's object, so a restart of it forgets the last hour). Since 2026-12-07 there is also a **daily cap of 300 MB** (stored, so a restart does not reset it): at most 300 MB a day from one account. There is no total cap; many accounts add up. |
| What at 1,000,000 messages with files? | About 1 TB at 1 MB each: the portal itself keeps nothing (it is a pass-through, no database of files), so Cloudflare is not a cost or limit here. The cost is NAS disk and the Chatwoot database rows (one row per file). Not an immediate risk with 12 TB free, but nothing cleans up by itself. |
| Does Chatwoot delete old files? | No. A file goes only when its conversation or contact is deleted (the delete jobs purge the attachments). Chatwoot has no retention setting for files. Use `scripts/prune-resolved.mjs` (below). |

### Clean-up of old conversations

`scripts/prune-resolved.mjs` deletes **resolved** conversations, with their messages and files, that have had no activity for N months. It is a dry run unless `--apply` is given.

```
export FOYERDESK_CHATWOOT_TOKEN_FILE=~/.config/chatwoot/admin-token   # or FOYERDESK_CHATWOOT_TOKEN
node scripts/prune-resolved.mjs --url https://support.example.com --account 1 --inbox 5 --months 12            # list only
node scripts/prune-resolved.mjs --url https://support.example.com --account 1 --inbox 5 --months 12 --apply    # delete
```

Only a conversation of the given inbox, with status resolved, idle longer than the window and **without the label `keep`** is chosen (give a conversation that label in Chatwoot to protect it; `--keep-label` changes the name). At most `--max` (default 200) per run, a quarter of a second between deletions. The window cannot be under 1 month. A customer who writes into a resolved conversation reopens it, which also restarts its idle time. Deleted conversations cannot be restored: tell customers in your privacy notice how long conversations are kept. Tests: `packages/worker/test/prune.test.mjs`.

**Decision (site owner, 2026-12-07): resolved conversations are kept 12 months after their last activity.** Text for the privacy notice: "Support conversations and the files attached to them are kept for 12 months after the last message in a closed conversation, then deleted. You can ask us to delete them earlier." The script's default window is already 12 months. **Scheduled since 2026-12-07:** the Worker has a weekly cron trigger (`17 3 * * SUN`, Sunday 03:17 UTC; a conversation must be idle for months, so more often only wastes requests) that does the same inside the Worker, with the Worker's own Chatwoot token (no new secret). It runs only when `RETENTION_MONTHS` is set (the Artanovskaya portal sets 12), reads the resolved conversations oldest first and stops at the first page that is not old enough, so a run with nothing to delete costs **one request**; it deletes at most `RETENTION_MAX` (default 30, at most 40) conversations a run and never makes more than 45 requests (a Worker may make 50 on the free plan), so a big backlog is cleared over several weeks, honours `RETENTION_KEEP_LABEL` (default `keep`), and `RETENTION_DRY_RUN=1` makes it only report. Each run writes one line to the Worker log (`retention {...}`; see it with `wrangler tail`). The token must be an administrator's, as deleting a conversation needs it. Code: `packages/worker/src/retention.mjs` (shared with the script), tests in `prune.test.mjs`.

Still recommended, each needs a decision from the site owner: (1) watch the size of the Chatwoot folder (below), not of the whole disk; (2) done: the weekly schedule above; (3) a ClamAV scan of the storage folder on the NAS (scheduled `clamscan`), or a scan service called from the Worker before the file goes to Chatwoot (adds a dependency and latency).

## Watching the size of the Chatwoot folder

What grows is the Chatwoot folder: `storage` (the files), `postgres` (messages, contacts, one row per file) and `redis` (small). The whole disk is not the measure: it is shared with other things and tells nothing about Chatwoot.

* **Budget: 20 GB for the whole Chatwoot folder** (`/share/Docker/Chatwoot` on the NAS), warning at 80 percent (16 GB). Chosen on 2026-12-07 from what is there: the part of the folder that could be read was about 6 MB (the database folder belongs to another user and was not readable from the work machine; read it on the NAS with `sudo du -sh /share/Docker/Chatwoot/*`), a database dump of 0.5 MB, files capped at 300 MB a day per customer and cleaned after 12 months. Twenty gigabytes is thousands of times today's size and still small for the NAS; review it when the folder passes 5 GB.
* **How:** `scripts/chatwoot-folder-size.sh /share/Docker/Chatwoot 20 /path/to/heartbeat.url` runs once a day from cron on the NAS (as the user that can read the whole folder, or with `sudo`). Under 80 percent it pings the heartbeat address of an UptimeRobot "Heartbeat" monitor; at or over, it stays silent and prints the sizes, so the monitor alerts after a day without a ping. The same alarm fires if the script stops running or the NAS is down. The address is a secret: it lives in a file next to the script, never in the repository. `--dry` as the last argument only prints.
* **Status:** script written and tested (under, over, wrong input). The monitor is **not** created: UptimeRobot's free plan refuses the Heartbeat type (checked 2026-12-07, any interval). Options when the NAS work is taken up: a paid plan, or the script writes the size to a small file that a normal HTTP monitor with a keyword reads. Postponed by the owner together with the other NAS tasks; the cron line waits too.

## Not done

An independent security review; virus scanning (a file is never executed or rendered by the portal, but it is not scanned); previews of PDF and Office files; HEIC pictures.
