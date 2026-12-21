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
    p.setDefaultTimeout(12000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    const snap = async (step) => {
      if (await p.evaluate(() => document.body.scrollWidth > innerWidth))
        throw Error("overflow");
      await p.screenshot({
        path: "../../docs/" + "live" + "-" + width + "-" + step + ".png",
        fullPage: false,
      });
    };
    await p.goto("http://localhost:3000");
    await p.getByText(/^(Local demo|Gemini)$/).waitFor();
    await snap("home");
    await p.locator(".chips button").first().click();
    await p.locator("[name=address]").fill("12 Garden Road");
    await click("Save preferences");
    await click("Spicy veg under ₹300");
    await p.locator(".add").first().waitFor();
    await snap("results");
    await p.locator(".add").first().click();
    await p.locator(".steps").first().waitFor({ state: "attached" });
    if (width <= 960) await p.locator(".mobile").click();
    await click("Review order");
    await p
      .locator(".sheet button")
      .filter({ hasText: "Yes, place" })
      .waitFor();
    await snap("review");
    await p.locator(".sheet button").filter({ hasText: "Yes, place" }).click();
    await p
      .locator(".sheet")
      .getByText(/Order ·/)
      .waitFor();
    await snap("tracking");
    await click("Cancel order");
    await p
      .locator(".sheet")
      .getByText(/Order · CANCELLED/)
      .waitFor();
    console.log(width, "passed");
    await p.close();
  }
} finally {
  await b.close();
}
