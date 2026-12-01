// Company flows: home, tender filters, "Can I bid?", vault upload, profile edit, language, isolation.
const path = require("path");
const { BASE, phone, login, shot, noHScroll, assert } = require("./helpers.cjs");

const T1 = "d0000000-0000-4000-8000-000000000001"; // classroom, building VI+, 350m
const T2 = "d0000000-0000-4000-8000-000000000002"; // gravel road, civil V+, value not stated, JV yes
const T3 = "d0000000-0000-4000-8000-000000000003"; // water, special groups only
const T4 = "d0000000-0000-4000-8000-000000000004"; // hospital, draft
const A_DOC = "a0000000-0000-4000-8000-000000000002";

async function check(page, tenderId) {
  await page.goto(`${BASE}/app/tenders/${tenderId}`);
  await Promise.all([page.waitForURL(/\/check$/, { timeout: 30000 }), page.click("form button[type=submit]")]);
  const banner = page.locator("div.border-2").first();
  return (await banner.innerText()).replace(/\s+/g, " ");
}

async function companyA() {
  const { browser, page, problems } = await phone();
  try {
    await login(page, "sample.owner.a@example.com", process.env.SAMPLE_PW_A, "en");
    assert(page.url().endsWith("/app"), "company A lands on home");
    assert(await page.locator("text=Mfano Builders Ltd (SAMPLE)").count() > 0, "company name shown");
    assert(await page.locator("header >> text=Sample").count() > 0, "SAMPLE badge in header");
    assert(await page.locator("text=/expired on/").count() > 0, "expired-document alert shown");
    await shot(page, "A-01-home"); await noHScroll(page, "home");

    // Tender list + filters
    await page.goto(`${BASE}/app/tenders`);
    let cards = await page.locator("main ul > li a").count();
    assert(cards === 3, `3 published tenders listed (got ${cards})`);
    assert(await page.locator("text=Value not stated").count() >= 1, "“Value not stated” shown for tender without value");
    assert(await page.locator(`a[href="/app/tenders/${T4}"]`).count() === 0, "draft tender is hidden");
    await shot(page, "A-02-tenders"); await noHScroll(page, "tenders");
    await page.goto(`${BASE}/app/tenders?within=14`);
    assert(await page.locator("main ul > li a").count() === 1, "closing-within-14-days filter");
    await page.goto(`${BASE}/app/tenders?vmax=400m&unstated=0`);
    assert(await page.locator("main ul > li a").count() === 1, "value filter excluding “not stated”");
    await page.goto(`${BASE}/app/tenders?vmax=400m`);
    assert(await page.locator("main ul > li a").count() === 3, "value filter including “not stated”");
    await page.goto(`${BASE}/app/tenders?category=civil&region=Pwani`);
    assert(await page.locator("main ul > li a").count() === 1, "category + region filter");
    await page.goto(`${BASE}/app/tenders?class=7`);
    const hrefs = await page.locator("main ul > li a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
    assert(hrefs.length === 1 && hrefs[0].endsWith(T3), "class filter: Class VII sees only the tender whose class is not stated");

    // Tender detail with citations
    await page.goto(`${BASE}/app/tenders/${T1}`);
    await page.locator("details summary:has-text('Source')").first().click();
    assert(await page.locator("blockquote").first().isVisible(), "citation quote opens");
    await shot(page, "A-03-tender-detail"); await noHScroll(page, "tender detail");

    // Can I bid?
    let b = await check(page, T1);
    assert(/Not yet/.test(b) && /Good fit/.test(b), `classroom: Not yet · Good fit (${b.slice(0, 60)})`);
    assert(await page.locator("text=before the closing date").count() > 0, "tax clearance expiring before closing is flagged");
    await shot(page, "A-04-check-classroom"); await noHScroll(page, "check");
    b = await check(page, T2);
    assert(/No/.test(b) && /Too large for now/.test(b), "gravel road: No · Too large (Class VI vs V+)");
    await shot(page, "A-05-check-road");
    b = await check(page, T3);
    assert(/No/.test(b), "water: No (reserved for special groups)");

    // Upload a renewed tax clearance -> classroom becomes Yes
    await page.goto(`${BASE}/app/documents`);
    await page.click("summary:has-text('Add a document')");
    await page.selectOption("select[name=document_type_code]", "tax_clearance");
    await page.fill("input[name=title]", "E2E SAMPLE Tax clearance (renewed)");
    await page.setInputFiles("input[name=file]", path.join(__dirname, "..", "samples", "SAMPLE_water_pipeline.pdf"));
    const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    await page.fill("input[name=expiry_date]", nextYear);
    await page.click("button:has-text('Save document')");
    await page.waitForSelector("text=Document saved.", { timeout: 30000 });
    await page.reload();
    assert(await page.locator("text=E2E SAMPLE Tax clearance (renewed)").count() > 0, "uploaded document appears in vault");
    const href = await page.locator("li", { hasText: "E2E SAMPLE Tax clearance" }).locator("a:has-text('Open file')").getAttribute("href");
    const resp = await page.request.get(`${BASE}${href}`, { maxRedirects: 0 });
    assert(resp.status() === 307 && /supabase\.co\/storage\/v1\/object\/sign\//.test(resp.headers().location), "private file opens via short-lived signed URL");
    await shot(page, "A-06-vault"); await noHScroll(page, "vault");
    b = await check(page, T1);
    assert(/Yes/.test(b) && /Good fit/.test(b), "after renewing: classroom becomes Yes · Good fit");
    await shot(page, "A-07-check-yes");

    // Edit the document: fix a wrongly typed expiry date and title
    await page.goto(`${BASE}/app/documents`);
    const card = page.locator("li", { hasText: "E2E SAMPLE Tax clearance" });
    await card.locator("summary:has-text('Edit')").click();
    await card.locator("input[name=title]").fill("E2E SAMPLE Tax clearance (edited)");
    await card.locator("input[name=expiry_date]").fill("2027-06-30");
    await card.locator("button:has-text('Save changes')").click();
    await page.waitForSelector("text=Changes saved.", { timeout: 30000 });
    await page.reload();
    assert(await page.locator("text=E2E SAMPLE Tax clearance (edited)").count() > 0, "document title and date edited");
    assert(await page.locator("li", { hasText: "(edited)" }).locator("text=30 Jun 2027").count() > 0, "new expiry date shown");

    // Clean up the uploaded doc
    await page.goto(`${BASE}/app/documents`);
    await page.locator("li", { hasText: "E2E SAMPLE Tax clearance" }).locator("button:has-text('Delete')").click();
    await page.waitForURL(/deleted=1/);
    assert(await page.locator("text=E2E SAMPLE Tax clearance").count() === 0, "document deleted");

    // Profile: add + delete a staff member
    await page.goto(`${BASE}/app/profile/staff`);
    await page.click("summary:has-text('Add staff member')");
    await page.fill("details:has(summary:has-text('Add staff member')) form input[name=name]", "E2E Quantity Surveyor");
    await page.fill("details:has(summary:has-text('Add staff member')) form input[name=position]", "Quantity Surveyor");
    await page.fill("details:has(summary:has-text('Add staff member')) form input[name=years_experience]", "6");
    await Promise.all([page.waitForURL(/saved=1/), page.click("details:has(summary:has-text('Add staff member')) form button[type=submit]")]);
    assert(await page.locator("text=E2E Quantity Surveyor").count() > 0, "staff member added");
    const row = page.locator("li", { hasText: "E2E Quantity Surveyor" });
    await row.locator("summary:has-text('Edit')").click();
    await row.locator("input[name=years_experience]").fill("9");
    await row.locator("button:has-text('Save changes')").click();
    await page.waitForFunction(() => /Years of experience\s*9\b/.test(document.querySelector("main")?.innerText ?? ""), null, { timeout: 30000 });
    const rowText = await page.locator("main li", { hasText: "E2E Quantity Surveyor" }).last().innerText();
    assert(/Years of experience\s*9\b/.test(rowText), "staff member edited (years 6 → 9)");
    await page.locator("li", { hasText: "E2E Quantity Surveyor" }).locator("button:has-text('Delete')").click();
    await page.waitForLoadState("networkidle");
    assert(await page.locator("text=E2E Quantity Surveyor").count() === 0, "staff member deleted");
    await page.goto(`${BASE}/app/profile/finances?error=field&field=turnover_tzs&list=financials`);
    assert(await page.locator("text=Check this field: Turnover (TZS)").count() > 0, "field validation message");
    await shot(page, "A-08-profile-finances"); await noHScroll(page, "finances");

    // Language switch to Swahili
    await page.goto(`${BASE}/app/tenders/${T1}/check`);
    await page.click("button:has-text('Kiswahili')");
    await page.waitForSelector("text=Naweza kuomba?");
    assert(await page.locator("text=Inakufaa").count() > 0, "Swahili result: Inakufaa");
    await shot(page, "A-09-check-sw");
    await page.click("button:has-text('English')");
    await page.waitForSelector("text=Can I bid?");

    // A is not staff
    const adm = await page.request.get(`${BASE}/admin`);
    assert(adm.status() === 404, "company user cannot open /admin");
    if (problems.length) console.log("Browser problems:\n" + problems.join("\n"));
  } finally {
    await browser.close();
  }
}

async function companyB() {
  const { browser, page, problems } = await phone();
  try {
    await login(page, "sample.owner.b@example.com", process.env.SAMPLE_PW_B, "sw");
    assert(await page.locator("text=Kijiji Works Co. (SAMPLE)").count() > 0, "company B sees its own name");
    let b = await check(page, T1);
    assert(/Hapana/.test(b) && /Kubwa kwa sasa/.test(b), "B classroom: Hapana · Kubwa kwa sasa (Class VII)");
    await shot(page, "B-01-check-sw");
    const r = await page.request.get(`${BASE}/app/documents/${A_DOC}/open`, { maxRedirects: 0 });
    assert(r.status() === 404, "B cannot open company A's document");
    await page.goto(`${BASE}/app/documents`);
    assert(await page.locator("text=SAMPLE NSSF compliance").count() === 0 && await page.locator("text=SAMPLE Youth group registration").count() === 1, "B sees its own documents and none of A's");
    if (problems.length) console.log("Browser problems:\n" + problems.join("\n"));
  } finally {
    await browser.close();
  }
}

async function newUser() {
  const { browser, page, problems } = await phone();
  try {
    await login(page, "sample.new@example.com", process.env.SAMPLE_PW_NEW, "sw");
    if (page.url().includes("/app/start")) {
      assert(true, "new user without company is sent to company setup");
      await shot(page, "N-01-start");
      await page.fill("input[name=name]", "SAMPLE Ujenzi Bora Ltd");
      await Promise.all([page.waitForURL(/profile\/basics\?wizard=1/), page.click("button[type=submit]")]);
      assert(true, "company created, wizard step 1");
      await page.fill("input[name=brela_reg_no]", "SAMPLE-BRELA-777");
      await page.fill("input[name=tin]", "123456789");
      await Promise.all([page.waitForURL(/profile\/crb\?wizard=1/), page.click("button[type=submit]")]);
      assert(true, "wizard moves to CRB step");
      await page.selectOption("details:has(summary:has-text('Ongeza usajili wa CRB')) form select[name=category]", "building");
      await page.selectOption("details:has(summary:has-text('Ongeza usajili wa CRB')) form select[name=class]", "6");
      await Promise.all([page.waitForURL(/saved=1/), page.click("details:has(summary:has-text('Ongeza usajili wa CRB')) form button[type=submit]")]);
      assert(await page.locator("text=Daraja la VI").count() > 0, "CRB registration saved");
      await shot(page, "N-02-wizard-crb"); await noHScroll(page, "wizard");
      for (let i = 0; i < 6; i++) {
        const btn = page.locator("button:has-text('Endelea'), button:has-text('Hifadhi na uendelee'), button:has-text('Maliza')").last();
        const before = page.url();
        await Promise.all([page.waitForURL((u) => u.toString() !== before, { timeout: 30000 }), btn.click()]);
        if (page.url().includes("welcome=1")) break;
      }
      assert(page.url().includes("welcome=1"), "wizard finishes on home");
      await shot(page, "N-03-home");
    } else {
      assert(page.url().endsWith("/app"), "returning new user goes home");
    }
    const b = await check(page, T1);
    assert(/Bado|Hapana/.test(b), `new company gets an honest result (${b.slice(0, 40)})`);
    if (problems.length) console.log("Browser problems:\n" + problems.join("\n"));
  } finally {
    await browser.close();
  }
}

(async () => {
  try {
    console.log("Company A"); await companyA();
    console.log("Company B"); await companyB();
    console.log("New user"); await newUser();
    console.log("COMPANY FLOWS OK");
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
})();
