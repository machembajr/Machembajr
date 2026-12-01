// Shared helpers for the end-to-end scripts (run against a local server with SAMPLE accounts).
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

function loadEnv() {
  const p = path.join(__dirname, "..", ".env.local");
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv();

const BASE = process.env.E2E_BASE || "http://localhost:3000";
const SHOTS = process.env.E2E_SHOTS || path.join(__dirname, "..", "e2e-shots");
fs.mkdirSync(SHOTS, { recursive: true });

async function phone() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "en-GB" });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  return { browser, ctx, page, problems };
}

async function login(page, email, password, lang = "en") {
  await page.context().addCookies([{ name: "locale", value: lang, url: BASE }]);
  await page.goto(`${BASE}/login`);
  await page.fill('form:has(input[name=password]) input[name=email]', email);
  await page.fill("input[name=password]", password);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), page.click("form:has(input[name=password]) button[type=submit]")]);
  await page.waitForLoadState("networkidle");
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

/** Fail if the page has horizontal scroll (phone layout check). */
async function noHScroll(page, label) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 1) throw new Error(`${label}: horizontal overflow of ${over}px`);
}

function assert(cond, msg) {
  if (!cond) throw new Error("ASSERT: " + msg);
  console.log("  ✓", msg);
}

module.exports = { BASE, SHOTS, phone, login, shot, noHScroll, assert };
