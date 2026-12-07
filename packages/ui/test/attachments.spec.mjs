import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { LIMITS, mockApi, msg, row } from "./mock.mjs";

// Files in the portal: the paperclip and the chips, what the browser refuses at once, what is sent (a form, never a changed JSON), how a file is shown in a message.
// The Worker decides by the bytes of a file; the page only saves the trip, so these tests check what the person sees and what is sent.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const file = (name, size = 100, mimeType = "application/octet-stream") => ({ name, mimeType, buffer: Buffer.alloc(size, 65) });
const open = async (page, { on = true, hash = "/topic/1", messages, extra = {} } = {}) => {
  const api = await mockApi(page, { topics: [row(1)], messages: { 1: messages ?? [msg(1, "visitor", "Hello"), msg(2, "support", "How can we help?")] }, attachments: on ? LIMITS : null, ...extra });
  await page.goto("/#" + hash);
  await expect(hash === "/new" ? page.getByTestId("create") : page.getByTestId("topic-title")).toBeVisible(); // on a phone the person's block is hidden inside a topic
  return api;
};
const reply = (page) => page.getByLabel("Reply", { exact: true });
const pick = (page, ...files) => page.getByTestId("file-input").setInputFiles(files);
const chips = (page) => page.getByTestId("file-chip");

test("files off: no paperclip in a topic and no attach button in a new topic", async ({ page }) => {
  await open(page, { on: false });
  await expect(reply(page)).toBeVisible();
  await expect(page.getByTestId("attach")).toHaveCount(0); await expect(page.getByTestId("file-input")).toHaveCount(0);
  await page.goto("/#/new");
  await expect(page.getByTestId("create")).toBeVisible();
  await expect(page.getByTestId("attach")).toHaveCount(0);
});

test("files on: a paperclip inside the reply box and a labelled button in the new topic form, both with a name", async ({ page }) => {
  await open(page);
  const clip = page.getByTestId("compose-box").getByTestId("attach");
  await expect(clip).toBeVisible(); await expect(clip).toHaveAccessibleName("Attach files");
  const box = await page.getByTestId("compose-box").boundingBox(), c = await clip.boundingBox(), send = await page.getByTestId("send").boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(box.x); expect(c.x + c.width).toBeLessThanOrEqual(send.x + 1); // in the box, before Send
  await page.goto("/#/new");
  await expect(page.getByRole("button", { name: "Attach files" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Attach files" })).toContainText("Attach files");
});

test("a chosen file is a chip with its name and size that can be removed; focus goes back to the paperclip", async ({ page }) => {
  await open(page);
  await pick(page, file("My CV.pdf", 2048), file("shot.png", 1500000));
  await expect(chips(page)).toHaveCount(2);
  await expect(chips(page).first()).toContainText("My CV.pdf"); await expect(chips(page).first()).toContainText("2.0 KB");
  await expect(chips(page).nth(1)).toContainText("1.4 MB");
  await page.getByRole("button", { name: "Remove My CV.pdf" }).click();
  await expect(chips(page)).toHaveCount(1); await expect(chips(page)).toContainText("shot.png");
  await expect(page.getByTestId("attach")).toBeFocused();
  await page.getByRole("button", { name: "Remove shot.png" }).click();
  await expect(page.getByTestId("file-chips")).toBeHidden();
});

test("the browser refuses at once what the Worker would refuse: wrong type, empty, too big, too many, too much together, and says why", async ({ page }) => {
  await open(page);
  const error = page.getByTestId("file-error");
  await pick(page, file("logo.svg")); await expect(error).toContainText("This type of file is not accepted"); await expect(chips(page)).toHaveCount(0);
  await pick(page, file("run.exe")); await expect(error).toContainText("not accepted");
  await pick(page, file("empty.pdf", 0)); await expect(error).toHaveText("A file is empty.");
  await pick(page, file("big.pdf", LIMITS.fileBytes + 1)); await expect(error).toContainText("too large (10 MB at most)");
  await pick(page, file("a.pdf"), file("b.pdf"), file("c.pdf"), file("d.pdf"), file("e.pdf"), file("f.pdf"));
  await expect(chips(page)).toHaveCount(5); await expect(error).toContainText("Too many files");
  await page.getByRole("button", { name: "Remove a.pdf" }).click(); await expect(error).toBeHidden(); // changing the list clears the old message
  await pick(page, file("x1.pdf", 9 * 1024 * 1024)); await pick(page, file("x2.pdf", 9 * 1024 * 1024)); // 5 chips: b, c, d, e + x1 is 5 already; the sixth is refused as too many
  await expect(chips(page)).toHaveCount(5);
});

test("files together over 20 MB are refused with the reason, and the same file chosen twice is one chip", async ({ page }) => {
  await open(page);
  await pick(page, file("one.pdf", 9 * 1024 * 1024)); await pick(page, file("two.pdf", 9 * 1024 * 1024));
  await pick(page, file("three.pdf", 4 * 1024 * 1024));
  await expect(chips(page)).toHaveCount(2); await expect(page.getByTestId("file-error")).toContainText("together are too large (20 MB at most)");
  const same = file("one.pdf", 9 * 1024 * 1024);
  await pick(page, same); await expect(chips(page)).toHaveCount(2);
});

test("a reply with a file is sent as a form with the request id, the text and the file; the box and the chips are emptied; the file shows in the thread", async ({ page }) => {
  const api = await open(page);
  await reply(page).fill("Here is my CV");
  await pick(page, file("My CV.pdf", 3000));
  await page.getByTestId("send").click();
  await expect(page.getByTestId("attachment").filter({ hasText: "My CV.pdf" })).toBeVisible();
  const sent = api.posts.at(-1);
  expect(sent.path).toBe("/topics/1/messages");
  expect(sent.body.message).toBe("Here is my CV"); expect(sent.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent.files).toEqual([{ name: "My CV.pdf", size: 3000, type: "application/octet-stream" }]);
  await expect(reply(page)).toHaveValue(""); await expect(page.getByTestId("file-chips")).toBeHidden();
  const link = page.getByTestId("attachment").filter({ hasText: "My CV.pdf" });
  await expect(link).toHaveAttribute("download", "My CV.pdf"); await expect(link).toContainText("2.9 KB");
  await expect(link).toHaveAttribute("href", /\/api\/support\/topics\/1\/messages\/\d+\/attachments\/\d+$/);
});

test("a message of only a file can be sent; with neither text nor file nothing is sent; text alone is still plain JSON", async ({ page }) => {
  const api = await open(page);
  await page.getByTestId("send").click();
  expect(api.posts.length).toBe(0);
  await pick(page, file("scan.pdf", 500));
  await page.getByTestId("send").click();
  await expect(page.getByTestId("attachment").filter({ hasText: "scan.pdf" })).toBeVisible();
  expect(api.posts.at(-1).body.message).toBe(""); expect(api.posts.at(-1).files.length).toBe(1);
  const jsonRequest = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/topics/1/messages"));
  await reply(page).fill("Only words"); await page.getByTestId("send").click();
  expect((await jsonRequest).headers()["content-type"]).toContain("application/json");
});

test("when the files are refused the reason is shown, the text and the chips stay, and the same files are retried with the same request id; other files get a new one", async ({ page }) => {
  const api = await open(page, { extra: {} });
  await reply(page).fill("Please see the file");
  await pick(page, file("odd.pdf", 800));
  api.filesFault = "reject";
  await page.getByTestId("send").click();
  await expect(page.getByTestId("topic-error")).toHaveText("The file could not be accepted. Please try another one.");
  await expect(reply(page)).toHaveValue("Please see the file"); await expect(chips(page)).toHaveCount(1);
  await page.getByTestId("send").click();
  await expect(page.getByTestId("attachment").filter({ hasText: "odd.pdf" })).toBeVisible();
  const [first, second] = api.posts.filter((p) => p.path === "/topics/1/messages");
  expect(second.body.requestId).toBe(first.body.requestId);
  await pick(page, file("a.pdf", 10)); await reply(page).fill("Next"); await page.getByTestId("send").click();
  await pick(page, file("b.pdf", 10)); api.filesFault = "type"; await reply(page).fill("Next again"); await page.getByTestId("send").click();
  await expect(page.getByTestId("topic-error")).toContainText("This type of file is not accepted");
  await pick(page, file("c.pdf", 10)); await page.getByTestId("send").click();
  const ids = api.posts.filter((p) => p.path === "/topics/1/messages").map((p) => p.body.requestId);
  expect(new Set(ids.slice(2)).size).toBeGreaterThan(1);
});

test("a screenshot pasted from the clipboard becomes a chip; pasted text is left alone", async ({ page }) => {
  await open(page);
  await reply(page).evaluate((box) => { const data = new DataTransfer(); data.items.add(new File([new Uint8Array([137, 80, 78, 71])], "image.png", { type: "image/png" })); box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); });
  await expect(chips(page)).toHaveCount(1); await expect(chips(page)).toContainText("image.png");
  const prevented = await reply(page).evaluate((box) => { const data = new DataTransfer(); data.setData("text/plain", "just words"); const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }); box.dispatchEvent(event); return event.defaultPrevented; });
  expect(prevented).toBe(false); await expect(chips(page)).toHaveCount(1);
});

test("files dropped on the reply form join the chips and the form shows it is a drop target meanwhile", async ({ page }) => {
  await open(page);
  const form = page.locator(".fd-composer");
  await form.evaluate((el) => { const data = new DataTransfer(); data.items.add(new File(["x"], "dropped.pdf", { type: "application/pdf" })); el.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true })); });
  await expect(form).toHaveClass(/fd-dragging/);
  await form.evaluate((el) => { const data = new DataTransfer(); data.items.add(new File(["x"], "dropped.pdf", { type: "application/pdf" })); el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true })); });
  await expect(form).not.toHaveClass(/fd-dragging/); await expect(chips(page)).toContainText("dropped.pdf");
});

test("a new topic with a file sends subject, text and file as a form and opens the topic with the file in it", async ({ page }) => {
  const api = await open(page, { hash: "/new" });
  await page.getByLabel("Subject (optional)").fill("My CV review");
  await page.getByLabel("Your question").fill("Could you look at my CV?");
  await pick(page, file("cv.pdf", 4000));
  await page.getByTestId("create").click();
  await expect(page.getByTestId("topic-title")).toHaveText("My CV review");
  const sent = api.posts.find((p) => p.path === "/topics");
  expect(sent.body).toMatchObject({ subject: "My CV review", message: "Could you look at my CV?" }); expect(sent.files.map((f) => f.name)).toEqual(["cv.pdf"]);
  await expect(page.getByTestId("attachment").filter({ hasText: "cv.pdf" })).toBeVisible();
});

test("when a new topic is made but its files did not arrive, the topic opens and says so", async ({ page }) => {
  const api = await open(page, { hash: "/new" });
  api.filesFault = "create";
  await page.getByLabel("Your question").fill("Question with a file that fails");
  await pick(page, file("cv.pdf", 4000));
  await page.getByTestId("create").click();
  await expect(page.getByTestId("topic-title")).toBeVisible();
  await expect(page.getByTestId("sent")).toHaveText("Your question was sent, but the files could not be uploaded. Please attach them again here.");
  await expect(page.getByTestId("attachment")).toHaveCount(0);
});

test("a picture in a message is a thumbnail that opens full size; its address goes through the Worker; the alt text is the name", async ({ page }) => {
  await open(page, { messages: [{ ...msg(1, "support", "Here is the template"), attachments: [{ id: 7, name: "template.png", size: 68, image: true }] }] });
  const img = page.getByTestId("attachment-image");
  await expect(img).toHaveAttribute("src", "/api/support/topics/1/messages/1/attachments/7"); await expect(img).toHaveAttribute("alt", "template.png");
  await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(1); // it really loaded
  const link = page.getByTestId("attachment");
  await expect(link).toHaveAttribute("target", "_blank"); await expect(link).toHaveAttribute("rel", /noopener/);
});

test("a picture the Worker will not show as one falls back to a download link instead of a broken image", async ({ page }) => {
  const api = await open(page, { messages: [{ ...msg(1, "support", "Check this"), attachments: [{ id: 8, name: "photo.png", size: 900, image: true }] }] });
  api.notImages.add(8);
  await page.reload();
  const fallback = page.getByTestId("attachment").filter({ hasText: "photo.png" });
  await expect(fallback).toBeVisible(); await expect(fallback).toHaveAttribute("download", "photo.png"); await expect(page.getByTestId("attachment-image")).toHaveCount(0);
});

test("a message from an older Worker (no attachments field) and a message of files only both render", async ({ page }) => {
  const { attachments: _none, ...oldStyle } = msg(1, "support", "Old style"); // what an older Worker sends: no attachments field
  await open(page, { messages: [oldStyle, { ...msg(2, "support", ""), attachments: [{ id: 9, name: "only-a-file.pdf", size: 1234, image: false }] }] });
  await expect(page.getByTestId("message")).toHaveCount(2);
  await expect(page.getByTestId("message").first()).toContainText("Old style");
  await expect(page.getByTestId("message").nth(1)).toContainText("only-a-file.pdf"); await expect(page.getByTestId("message").nth(1).locator("time")).toHaveCount(1);
});

test("a very long file name wraps in the message and is cut with an ellipsis in the chip; nothing pushes the page sideways", async ({ page }) => {
  const long = "A-very-long-file-name-for-a-curriculum-vitae-with-many-words-and-no-reason-to-stop-" + "x".repeat(60) + ".pdf";
  await open(page, { messages: [{ ...msg(1, "support", "File"), attachments: [{ id: 10, name: long, size: 5000, image: false }] }] });
  await pick(page, file(long, 100));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const bubble = await page.getByTestId("attachments").boundingBox(), main = await page.locator(".fd-thread").boundingBox();
  expect(bubble.x + bubble.width).toBeLessThanOrEqual(main.x + main.width + 1);
  const chip = await chips(page).first().boundingBox(), form = await page.locator(".fd-composer").boundingBox();
  expect(chip.x + chip.width).toBeLessThanOrEqual(form.x + form.width + 1);
});

for (const scheme of ["light", "dark"]) {
  test(`no accessibility violations with chips, a file and a picture in the thread (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await open(page, { messages: [{ ...msg(1, "visitor", "My CV"), attachments: [{ id: 1, name: "cv.pdf", size: 4000, image: false }] },
      { ...msg(2, "support", "Thanks, the template"), attachments: [{ id: 2, name: "template.png", size: 68, image: true }, { id: 3, name: "guide.docx", size: 9000, image: false }] }] });
    await pick(page, file("reply.pdf", 300), file("screen.png", 400));
    await expect(page.getByTestId("attachment-image")).toBeVisible();
    const result = await new AxeBuilder({ page }).include(".fd").analyze();
    expect(result.violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).join(" | "))).toEqual([]);
  });
}
