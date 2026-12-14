import { chromium } from "playwright-core";
import path from "node:path";

const baseUrl = process.env.BASE_URL || "http://localhost:4173";
const pdfPaths = process.argv.slice(2);
if (pdfPaths.length < 2) throw new Error("Pass at least two PDF file paths.");

const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--disable-extensions", "--no-first-run", "--no-default-browser-check"],
});

const errors = [];
const failedRequests = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

function watch(page, label) {
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${label}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) failedRequests.push(`${label}: ${response.status()} ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText;
    if (failure && failure !== "net::ERR_ABORTED") failedRequests.push(`${label}: ${failure} ${request.url()}`);
  });
}

const home = await context.newPage();
watch(home, "home");
await home.goto(baseUrl, { waitUntil: "domcontentloaded" });
await home.waitForSelector("#pdf-file");
await home.waitForTimeout(1000);

await home.locator("#pdf-file").setInputFiles({
  name: "not-a-pdf.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("not a pdf"),
});
await home.locator(".primary-button").waitFor({ state: "visible" });
await home.waitForFunction(() => !document.querySelector(".primary-button")?.disabled);
await home.locator(".upload-form").evaluate((form) => form.requestSubmit());
await home.waitForSelector(".form-error");
const rejectedInvalidFile = (await home.locator(".form-error").textContent())?.includes("not a valid PDF") || false;

const documents = [];
for (const [index, pdfPath] of pdfPaths.entries()) {
  await home.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await home.waitForTimeout(1000);
  await home.locator("#pdf-file").setInputFiles(pdfPath);
  await home.waitForFunction(() => !document.querySelector(".primary-button")?.disabled);
  await home.locator(".upload-form").evaluate((form) => form.requestSubmit());
  await home.waitForSelector(".result-url, .form-error", { timeout: 180000 });
  if (await home.locator(".form-error").count()) {
    throw new Error(`Upload failed for ${pdfPath}: ${await home.locator(".form-error").textContent()}`);
  }
  const viewerUrl = await home.locator(".result-url").inputValue();

  const viewer = await context.newPage();
  watch(viewer, `viewer-${index + 1}`);
  await viewer.goto(viewerUrl, { waitUntil: "domcontentloaded" });
  const expectedName = `${path.basename(pdfPath).replace(/\.pdf$/i, "").trim().replace(/[.\s]+$/, "")}.pdf`;
  const documentName = (await viewer.locator(".document-name").textContent())?.trim();
  const title = await viewer.title();
  const description = await viewer.locator('meta[name="description"]').getAttribute("content");
  const openGraphTitle = await viewer.locator('meta[property="og:title"]').getAttribute("content");
  const downloadUrl = await viewer.locator('.viewer-actions a').getAttribute("href");
  const normalizedExpectedName = expectedName.replace(/\s+/g, " ");
  if (documentName !== expectedName || !title.replace(/\s+/g, " ").includes(normalizedExpectedName) || !description?.includes(expectedName) || !description.includes("Download available") || !openGraphTitle?.includes(expectedName)) {
    throw new Error(`Share metadata failed: ${JSON.stringify({ pdfPath, expectedName, documentName, title, description, openGraphTitle })}`);
  }
  if (!downloadUrl?.includes("download=1")) throw new Error(`Download URL missing for ${pdfPath}.`);
  try {
    await viewer.waitForFunction(() => document.querySelectorAll(".pdf-page").length > 1, null, { timeout: 240000 });
  } catch (viewerError) {
    console.error(JSON.stringify({
      viewerUrl,
      statusText: await viewer.locator(".status").textContent().catch(() => null),
      errors,
      failedRequests,
    }, null, 2));
    throw viewerError;
  }
  await viewer.waitForFunction(() => document.querySelectorAll(".pdf-page canvas.is-ready").length > 0, null, { timeout: 240000 });
  const pageCount = await viewer.locator(".pdf-page").count();
  const initialPage = await viewer.locator(".page-control input").inputValue();
  await viewer.locator(".nav-button.next").click();
  await viewer.waitForTimeout(900);
  const pageAfterNext = await viewer.locator(".page-control input").inputValue();
  documents.push({ pdfPath, viewerUrl, documentName, title, description, downloadUrl, pageCount, initialPage, pageAfterNext });
  await viewer.close();
}

if (documents[0].viewerUrl === documents[1].viewerUrl) throw new Error("Uploads did not receive unique viewer URLs.");

const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const mobile = await mobileContext.newPage();
watch(mobile, "mobile");
await mobile.goto(documents[0].viewerUrl, { waitUntil: "domcontentloaded" });
await mobile.waitForFunction(() => document.querySelectorAll(".pdf-page").length > 1, null, { timeout: 240000 });
await mobile.waitForFunction(() => document.querySelectorAll(".pdf-page canvas.is-ready").length > 0, null, { timeout: 240000 });
const horizontalOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const cdp = await mobileContext.newCDPSession(mobile);
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchStart",
  touchPoints: [{ x: 145, y: 400 }, { x: 245, y: 400 }],
});
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchMove",
  touchPoints: [{ x: 100, y: 400 }, { x: 290, y: 400 }],
});
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await mobile.waitForTimeout(800);
const pageAfterPinch = await mobile.locator(".page-control input").inputValue();

await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 310, y: 420 }] });
await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 70, y: 420 }] });
await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await mobile.waitForTimeout(900);
const pageAfterSwipe = await mobile.locator(".page-control input").inputValue();

if (!rejectedInvalidFile) throw new Error("Invalid PDF content was not rejected.");
if (documents.some((document) => document.initialPage !== "1" || document.pageAfterNext !== "2")) {
  throw new Error("One or more uploaded documents failed page navigation.");
}
if (pageAfterPinch !== "1" || pageAfterSwipe !== "2") {
  throw new Error(`Gesture separation failed: pinch=${pageAfterPinch}, swipe=${pageAfterSwipe}`);
}
if (horizontalOverflow) throw new Error("Mobile viewer has horizontal overflow.");
if (errors.length || failedRequests.length) {
  throw new Error(JSON.stringify({ errors, failedRequests }, null, 2));
}

console.log(JSON.stringify({
  baseUrl,
  anonymousAccess: true,
  rejectedInvalidFile,
  documents,
  pageAfterPinch,
  pageAfterSwipe,
  horizontalOverflow,
  errors,
  failedRequests,
}, null, 2));

await mobileContext.close();
await context.close();
await browser.close();
