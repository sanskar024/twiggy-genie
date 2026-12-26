import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [360, 390, 768, 1440]) {
    const p = await b.newPage({
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(30000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    const snap = async (step) => {
      await p.evaluate(() => document.fonts.ready);
      if (await p.evaluate(() => document.body.scrollWidth > innerWidth))
        throw Error("overflow");
      await p.screenshot({
        path: "../../docs/" + "live" + "-" + width + "-" + step + ".png",
        fullPage: false,
      });
    };
    await p.goto(process.env.WEB_URL || "http://localhost:3000");
    await p.getByRole("heading", { name: "What are you craving?" }).waitFor();
    await snap("home");
    await click("Profile menu");
    await p.getByText("Sign in or create account", { exact: true }).click();
    await p.locator("[name=email]").fill(`test-${crypto.randomUUID()}@example.com`);
    await click("Create account");
    const password = crypto.randomUUID();
    await p.locator("[name=password]").fill(password);
    const confirm = p.getByLabel("Confirm password");
    await confirm.fill(password + "x");
    await click("Create account");
    await p.getByText(/Passwords don’t match/).waitFor();
    await confirm.fill(password);
    await click("Create account");
    await p.locator("[name=email]").waitFor({ state: "hidden" });
    await p
      .locator('button[aria-label^="Edit delivery address"]')
      .first()
      .click();
    await p.locator("[name=address]").fill("12 Garden Road");
    await click("Save preferences");
    await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/api/chat")),
      click("Spicy veg under ₹300"),
    ]);
    await p.locator("[data-latest] .add").first().waitFor();
    await p.locator(".add").first().waitFor();
    await snap("results");
    await p.locator(".add").first().click();
    await p.locator(".steps").first().waitFor({ state: "attached" });
    if (width <= 960) await p.locator(".mobile").click();
    await click("Review order");
    const cart = p.locator(width <= 960 ? ".sheet" : "aside");
    await cart.locator("button").filter({ hasText: "Yes, place" }).waitFor();
    await snap("review");
    await cart.locator("button").filter({ hasText: "Yes, place" }).click();
    await cart.getByText(/Demo order #/).waitFor();
    await snap("tracking");
    await click("Cancel demo order");
    await cart.getByText(/order was cancelled/).waitFor();
    console.log(width, "passed");
    await p.close();
  }
} finally {
  await b.close();
}
