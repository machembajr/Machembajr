// Expert flow: upload SAMPLE tender PDFs, add requirements with exact citations, approve, publish.
const path = require("path");
const { BASE, phone, login, shot, noHScroll, assert } = require("./helpers.cjs");

const SAMPLES = path.join(__dirname, "..", "samples");

const TENDERS = [
  {
    id: "d0000000-0000-4000-8000-000000000001",
    pdf: "SAMPLE_classroom_block.pdf",
    reqs: [
      { kind: "crb_registration", text: "Registered with CRB as Building Contractor Class VI or above.", sw: "Awe amesajiliwa na CRB kama Mkandarasi wa Majengo Daraja la VI au zaidi.", p: { category: "building", max_class: "6" }, page: 1, clause: "Invitation para 1", quote: "registered with the Contractors Registration Board (CRB) as Building Contractors Class VI and above" },
      { kind: "document", text: "Valid Tax Clearance Certificate issued by TRA.", sw: "Cheti halali cha uthibitisho wa kulipa kodi kutoka TRA.", p: { document_type_code: "tax_clearance" }, page: 2, clause: "BDS ITB 11.1", quote: "The Bidder shall submit with its bid a valid Tax Clearance Certificate issued by TRA." },
      { kind: "document", text: "Copy of Certificate of Incorporation or Business Registration.", sw: "Nakala ya cheti cha usajili wa kampuni au biashara.", p: { document_type_code: "brela_incorporation" }, page: 2, clause: "BDS ITB 11.2", quote: "a copy of the Certificate of Incorporation or Business Registration" },
      { kind: "bid_security", text: "Bid-Securing Declaration (no bank guarantee needed).", sw: "Tamko la dhamana ya zabuni (dhamana ya benki haihitajiki).", p: { security_type: "declaration" }, page: 2, clause: "BDS ITB 19.1", quote: "The Bidder shall furnish a Bid-Securing Declaration." },
      { kind: "key_date", text: "Mandatory site visit.", sw: "Kutembelea eneo la mradi ni lazima.", p: { date_kind: "site_visit" }, page: 2, clause: "BDS ITB 7.4", quote: "Attendance at the site visit is mandatory." },
      { kind: "experience", text: "At least 1 similar contract of TZS 200,000,000 or more in the last 5 years.", sw: "Angalau mkataba 1 unaofanana wa TZS 200,000,000 au zaidi ndani ya miaka 5.", p: { min_contracts: "1", min_value_tzs: "200000000", within_years: "5", category: "building" }, page: 3, clause: "Section III 2.1", quote: "completed at least one (1) contract of a similar nature" },
      { kind: "turnover", text: "Average annual turnover of at least TZS 400,000,000 over 3 years.", sw: "Wastani wa mauzo ya mwaka wa angalau TZS 400,000,000 kwa miaka 3.", p: { min_avg_annual_tzs: "400000000", years: "3" }, page: 3, clause: "Section III 2.2", quote: "Minimum average annual construction turnover of TZS 400,000,000" },
      { kind: "staff", text: "1 Civil Engineer (ERB) with 5+ years of experience.", sw: "Mhandisi wa Ujenzi 1 (ERB) mwenye uzoefu wa miaka 5+.", p: { position_keyword: "civil engineer", min_count: "1", min_years: "5" }, page: 3, clause: "Section III 2.3", quote: "One Civil Engineer registered with ERB with at least 5 years of experience." },
      { kind: "equipment", text: "1 concrete mixer (owned or leased).", sw: "Mashine 1 ya kuchanganya zege (inayomilikiwa au kukodishwa).", p: { type_keyword: "concrete mixer", min_quantity: "1" }, page: 3, clause: "Section III 2.4", quote: "One concrete mixer (owned or leased)." },
    ],
  },
  {
    id: "d0000000-0000-4000-8000-000000000002",
    pdf: "SAMPLE_gravel_road.pdf",
    reqs: [
      { kind: "crb_registration", text: "Registered with CRB as Civil Works Contractor Class V or above.", sw: "Awe amesajiliwa na CRB kama Mkandarasi wa Ujenzi wa Kiraia Daraja la V au zaidi.", p: { category: "civil", max_class: "5" }, page: 1, clause: "Invitation", quote: "registered with CRB as Civil Works Contractors Class V and above" },
      { kind: "bid_security", text: "Bank guarantee of TZS 6,000,000.", sw: "Dhamana ya benki ya TZS 6,000,000.", p: { security_type: "guarantee", amount_tzs: "6000000" }, page: 2, clause: "BDS ITB 19.1", quote: "bid security in the form of a bank guarantee of TZS 6,000,000" },
      { kind: "document", text: "Valid Tax Clearance Certificate.", sw: "Cheti halali cha kodi.", p: { document_type_code: "tax_clearance" }, page: 2, clause: "BDS ITB 11.1", quote: "The Bidder shall submit a valid Tax Clearance Certificate." },
      { kind: "experience", text: "2 road contracts of TZS 500,000,000+ each in the last 5 years.", sw: "Mikataba 2 ya barabara ya TZS 500,000,000+ kila mmoja ndani ya miaka 5.", p: { min_contracts: "2", min_value_tzs: "500000000", within_years: "5", category: "civil" }, page: 3, clause: "Section III 2.1", quote: "completed at least two (2) contracts of road works, each with a value" },
      { kind: "turnover", text: "Average annual turnover of TZS 1,200,000,000 over 3 years.", sw: "Wastani wa mauzo ya mwaka wa TZS 1,200,000,000 kwa miaka 3.", p: { min_avg_annual_tzs: "1200000000", years: "3" }, page: 3, clause: "Section III 2.2", quote: "Minimum average annual turnover of TZS 1,200,000,000 over the last three (3) years." },
      { kind: "credit", text: "Access to credit of at least TZS 300,000,000.", sw: "Uwezo wa mkopo wa angalau TZS 300,000,000.", p: { min_amount_tzs: "300000000" }, page: 3, clause: "Section III 2.3", quote: "Access to credit facilities of not less than TZS 300,000,000." },
      { kind: "equipment", text: "1 motor grader (owned or leased).", sw: "Greda 1 (inayomilikiwa au kukodishwa).", p: { type_keyword: "grader", min_quantity: "1" }, page: 3, clause: "Section III 2.4", quote: "one motor grader and one vibrating roller (owned or leased)" },
    ],
  },
  {
    id: "d0000000-0000-4000-8000-000000000003",
    pdf: "SAMPLE_water_pipeline.pdf",
    reqs: [
      { kind: "crb_registration", text: "Registered with CRB as Civil Works Contractor Class VI or above.", sw: "Awe amesajiliwa na CRB kama Mkandarasi wa Ujenzi wa Kiraia Daraja la VI au zaidi.", p: { category: "civil", max_class: "6" }, page: 1, clause: "Invitation", quote: "registered with CRB as Civil Works Contractors Class VI and above" },
      { kind: "eligibility", text: "Reserved for registered special groups (women, youth, PWD).", sw: "Imetengwa kwa makundi maalum yaliyosajiliwa (wanawake, vijana, wenye ulemavu).", p: { special_group_required: "true" }, page: 1, clause: "Invitation", quote: "This tender is reserved for registered special groups" },
      { kind: "document", text: "Valid Tax Clearance Certificate.", sw: "Cheti halali cha kodi.", p: { document_type_code: "tax_clearance" }, page: 2, clause: "Section III 2.1", quote: "The Bidder shall submit a valid Tax Clearance Certificate" },
      { kind: "document", text: "Valid NSSF compliance certificate.", sw: "Cheti halali cha utii wa NSSF.", p: { document_type_code: "nssf_compliance" }, page: 2, clause: "Section III 2.1", quote: "a valid NSSF compliance certificate" },
      { kind: "other", text: "Experience in pipe laying works (no minimum stated).", sw: "Uzoefu wa kulaza mabomba (kiwango cha chini hakijatajwa).", p: {}, page: 2, clause: "Section III 2.2", quote: "Experience in pipe laying works is required." },
    ],
  },
];

(async () => {
  const { browser, page, problems } = await phone();
  try {
    await login(page, "sample.admin@example.com", process.env.SAMPLE_PW_ADMIN);
    assert(page.url().includes("/admin"), "expert lands on /admin");
    await shot(page, "admin-01-queue");

    for (const T of TENDERS) {
      console.log("Tender", T.id);
      await page.goto(`${BASE}/admin/tenders/${T.id}`);
      const already = await page.locator(`text=${T.pdf}`).count();
      if (!already) {
        await page.setInputFiles("input[name=file][accept='application/pdf']", path.join(SAMPLES, T.pdf));
        await page.click("button:has-text('Upload PDF')");
        await page.waitForSelector("text=/Uploaded and read \\d+ pages/", { timeout: 60000 });
        assert(true, `uploaded ${T.pdf} and read its pages`);
        await page.reload();
      }
      for (const r of T.reqs) {
        const exists = await page.locator(`#review p.font-medium:text-is("${r.text}")`).count();
        if (exists) continue;
        await page.goto(`${BASE}/admin/tenders/${T.id}?addkind=${r.kind}#add`);
        const form = page.locator("#add form");
        await form.locator("textarea[name=text_en]").fill(r.text);
        await form.locator("textarea[name=text_sw]").fill(r.sw);
        for (const [k, v] of Object.entries(r.p)) {
          const el = form.locator(`[name=p_${k}]`);
          if ((await el.evaluate((e) => e.tagName)) === "SELECT") await el.selectOption(v); else await el.fill(v);
        }
        await form.locator("input[name=source_page]").fill(String(r.page));
        await form.locator("input[name=source_clause]").fill(r.clause);
        await form.locator("textarea[name=source_quote]").fill(r.quote);
        await Promise.all([page.waitForURL(/reqsaved=1|requnverified=1/), form.locator("button[type=submit]").click()]);
        assert(page.url().includes("reqsaved=1"), `citation verified: ${r.kind} p.${r.page}`);
      }
      // A deliberately wrong quote must be flagged, then removed.
      if (T === TENDERS[0]) {
        await page.goto(`${BASE}/admin/tenders/${T.id}?addkind=other#add`);
        const form = page.locator("#add form");
        await form.locator("textarea[name=text_en]").fill("TEST invented requirement");
        await form.locator("input[name=source_page]").fill("3");
        await form.locator("textarea[name=source_quote]").fill("Bidders must have ten years of experience in hospitals.");
        await Promise.all([page.waitForURL(/requnverified=1|reqsaved=1/), form.locator("button[type=submit]").click()]);
        assert(page.url().includes("requnverified=1"), "invented quote is flagged as NOT verified");
        const card = page.locator("#review > div", { hasText: "TEST invented requirement" });
        await card.locator("button:has-text('Reject')").click();
        await page.waitForLoadState("networkidle");
        assert(await page.locator("#review > div", { hasText: "TEST invented requirement" }).locator("text=rejected").count() > 0, "expert rejects it");
      }
      await page.goto(`${BASE}/admin/tenders/${T.id}`);
      await shot(page, `admin-review-${T.pdf.replace(".pdf", "")}`);
      await noHScroll(page, "admin review");
      if (await page.locator("button:has-text('Publish to companies')").count()) {
        await Promise.all([page.waitForURL(/published=1|publish=/), page.click("button:has-text('Publish to companies')")]);
        assert(page.url().includes("published=1"), `published ${T.pdf}`);
      }
    }

    // Publishing must be blocked when rules are not met (hospital tender: no buyer requirements approved).
    await page.goto(`${BASE}/admin/tenders/d0000000-0000-4000-8000-000000000004`);
    await Promise.all([page.waitForURL(/publish=/), page.click("button:has-text('Publish to companies')")]);
    assert(page.url().includes("none"), "cannot publish a tender with no approved requirements");
    await shot(page, "admin-publish-blocked");

    await page.goto(`${BASE}/admin/reference`);
    assert(await page.locator("text=SAMPLE placeholders").count() > 0, "reference page warns that CRB limits are placeholders");
    await page.goto(`${BASE}/admin/accuracy`);
    await noHScroll(page, "accuracy");
    if (problems.length) console.log("Browser problems:\n" + problems.join("\n"));
    console.log("ADMIN FLOW OK");
  } catch (e) {
    await shot(page, "admin-FAILED");
    console.error(e);
    if (problems.length) console.log("Browser problems:\n" + problems.join("\n"));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
