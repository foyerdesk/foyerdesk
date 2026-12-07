# Attachments

A customer can send files with a message (a CV, a screenshot) and see the files the team sends back. Off by default: the site owner switches it on with `ATTACHMENTS=1` on the Worker.

## What is accepted

Up to **5 files** per message, **10 MB** each, **20 MB** together, and an hourly budget per customer (default **100 MB**, `ATTACHMENT_HOURLY_MB`).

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

Chatwoot's file address names Chatwoot's public address (`FRONTEND_URL`), which after a move or behind a proxy may not be the address the Worker is configured with (the Artanovskaya Chatwoot still named `support.lavatti.com` on 2026-12-07). The part that matters, `/rails/active_storage/...`, is signed and independent of the host, so such a path is **always fetched from the configured `CHATWOOT_BASE_URL`**, whatever host the address names; a redirect is followed (at most 3) under the same rule. Any other address is fetched only from Chatwoot itself or a host listed in `ATTACHMENT_HOSTS` (comma-separated, for object storage such as S3), always over https. The Chatwoot token is never sent to a file address. Still set `FRONTEND_URL` in Chatwoot to its real address: its e-mails use it too.

## Settings

| Variable | Meaning |
|---|---|
| `ATTACHMENTS` | `1` switches files on. Off: no upload, no download, a message of files only is invisible. The session answer tells the page (`attachments` with the limits, or `null`). |
| `ATTACHMENT_HOSTS` | Extra https hosts a file may come from (object storage). Empty by default. |
| `ATTACHMENT_HOURLY_MB` | Bytes a customer may upload an hour, in MB. Default 100. |

## Tests

`packages/worker/test/attachments.test.mjs` (rules, names, limits, budget, source address), `acceptance.mjs` (the Worker against a simulated Chatwoot: upload, idempotency, refusals, other customers, operator files, redirects and hosts, budget, files off), `packages/ui/test/attachments.spec.mjs` (the page), and `probes/probe_attachments.mjs` (the facts above against a real Chatwoot; it creates a throwaway contact and conversation and deletes both).

## Not done

An independent security review; virus scanning (a file is never executed or rendered by the portal, but it is not scanned); previews of PDF and Office files; HEIC pictures.
