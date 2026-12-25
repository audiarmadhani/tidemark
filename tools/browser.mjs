// Opens one headless Chrome with WebGPU on a page of the running dev server, prints its errors and always closes it.
import { chromium } from "playwright-core";

export async function withPage(path, work, { width = 1280, height = 800, scale = 1 } = {}) {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
  let errors = 0;
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    const say = (kind, text) => { if (++errors < 8) console.log(`[${kind}]`, text.slice(0, 1800)); };
    page.on("console", (m) => { if (["error", "warning"].includes(m.type())) say(m.type(), m.text()); });
    page.on("pageerror", (e) => say("pageerror", e.message));
    await page.goto(`http://localhost:${process.env.PORT ?? 5331}${path}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    return await work(page);
  } finally { await browser.close(); if (errors) { console.log(`${errors} page errors or warnings`); process.exitCode = 1; } }
}
