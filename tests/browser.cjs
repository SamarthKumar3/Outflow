const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    const user = "demo_" + crypto.randomBytes(4).toString("hex");
    const pass = crypto.randomBytes(12).toString("hex");
    await page.goto("http://127.0.0.1:8080/login");
    await page.getByText("Explore demo data").click();
    await page.waitForSelector(".metric");
    assert.equal(await page.locator("#actions button").count(), 0);
    await page.getByText("Reports", { exact: true }).first().click();
    await page.waitForSelector("table");
    assert(page.url().includes("/demo?"));
    await page.goto("http://127.0.0.1:8080/login");
    await page.locator("summary").click();
    for (const action of ["register", "login"]) {
      const form = page.locator('form[action="/' + action + '"]');
      await form.locator("[name=username]").fill(user);
      await form.locator("[name=password]").fill(pass);
      await form.locator("button").click();
    }
    await page.waitForSelector(".metric");
    assert(
      (await page.locator(".metric").first().textContent()).includes("₹0.00"),
    );
    const data = await page.evaluate(() => ({
      today: state.today,
      month: state.month,
    }));
    const post = async (path, values) => {
      const ok = await page.evaluate(
        async ([p, v]) => {
          const r = await fetch(p, {
            method: "POST",
            body: new URLSearchParams({ ...v, _csrf: state.token }),
          });
          return r.ok && !r.url.includes("invalid");
        },
        [path, values],
      );
      assert(ok, path);
    };
    for (let i = 5; i >= 0; i--) {
      const m = await page.evaluate((i) => shift(-i), i);
      for (const [description, category, amount] of [
        ["Monthly salary", "Income", 82500 - i * 2500],
        ["Apartment rent", "Housing", 21000],
        ["Groceries", "Food", 4250 + 780 * i],
        ["Metro pass", "Travel", 1250 + 160 * i],
        ["Home supplies", "Shopping", 3500 + (i % 2) * 7800],
      ]) {
        await post("/save", {
          description,
          category,
          amount,
          spent: m + "-01",
        });
      }
    }
    await page.reload();
    await page.locator("[data-open=entry]").first().click();
    await page.fill("[name=description]", "Café lunch");
    await page.fill("[name=amount]", "450.25");
    await page.locator("dialog form button").first().click();
    await page.getByText("Café lunch", { exact: false }).first().waitFor();
    for (const [category, amount] of [
      ["Food", 6000],
      ["Travel", 3000],
      ["Shopping", 5000],
      ["Housing", 21000],
    ]) {
      await post("/budget", { month: data.month, category, amount });
    }
    await post("/bill", {
      month: data.month,
      label: "Internet plan",
      category: "Bills",
      amount: 899,
      day: 12,
    });
    const tab = async (v) => {
      await page.locator("nav").getByText(v).click();
      await page.waitForSelector("#page section");
    };
    await tab("Bills");
    await page.locator(".bill button").first().click();
    await page.getByText("Paid", { exact: true }).waitFor();
    await tab("Transactions");
    await page.fill("[type=search]", "Café");
    assert.equal(await page.locator(".row").count(), 1);
    const dl = page.waitForEvent("download");
    await page.getByText("Export CSV").click();
    assert((await dl).suggestedFilename().endsWith(".csv"));
    await tab("Overview");
    await page.addStyleTag({
      content:
        'aside form span{font-size:0}aside form span:after{content:"Demo";font-size:14px}*{animation:none!important}',
    });
    await page.screenshot({ path: "docs/overview.png", fullPage: true });
    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      for (const v of [
        "Budgets",
        "Reports",
        "Bills",
        "Transactions",
        "Overview",
      ]) {
        await tab(v);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          v + width,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS: signup, login, empty state, six months, payments, CSV and five tabs at three sizes",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
