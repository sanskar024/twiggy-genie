import assert from "node:assert/strict";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const failures = [];
try {
  for (const width of [360, 390, 768, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      reducedMotion: "reduce",
    });
    const p = await context.newPage();
    p.setDefaultTimeout(30000);
    const inspect = async (stage) => {
      const v = (
        await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations;
      for (const issue of v)
        failures.push([width, stage, issue.id, issue.nodes[0].target]);
      const small = await p
        .locator("button:visible,summary:visible,input:visible,select:visible")
        .evaluateAll((els) =>
          els
            .filter(
              (el) =>
                el.getBoundingClientRect().width < 44 ||
                el.getBoundingClientRect().height < 44,
            )
            .map((el) => el.outerHTML.slice(0, 75)),
        );
      if (small.length) failures.push([width, stage, small]);
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    };
    await p.goto(process.env.WEB_URL || "http://localhost:3000");
    await p.getByRole("heading", { name: "What are you craving?" }).waitFor();
    await inspect("home");
    await p.keyboard.press("Tab");
    assert(
      await p.evaluate(
        () =>
          document.activeElement.matches("button:focus-visible") &&
          getComputedStyle(document.activeElement).outlineStyle !== "none",
      ),
    );
    await p.keyboard.press("Enter");
    await p.getByRole("dialog").waitFor();
    await inspect("preferences");
    await p.keyboard.press("Escape");
    const draft = p.getByLabel("Message Twiggy Genie");
    await draft.fill("spicy veg");
    if (width <= 960) {
      await p.locator(".mobile").click();
      await p.keyboard.press("Escape");
      assert.equal(await draft.inputValue(), "spicy veg");
    }
    let count = 0;
    await p.route("**/api/chat", async (r) => {
      count++;
      await new Promise((resolve) => setTimeout(resolve, 400));
      await r.fulfill({
        contentType: "text/event-stream",
        body: 'data: {"progress":"Checking"}\n\n',
      });
    });
    await draft.press("Enter");
    await draft.press("Enter");
    await p.getByText(/Connection interrupted/).waitFor();
    assert.equal(count, 1);
    assert.equal(await draft.inputValue(), "spicy veg");
    await p.unroute("**/api/chat");
    await context.setOffline(true);
    await draft.press("Enter");
    await p.getByText(/Offline/).waitFor();
    await context.setOffline(false);
    await draft.press("Enter");
    await p.locator("[data-latest] .add").first().waitFor();
    await p
      .locator(".cards h3")
      .first()
      .evaluate(
        (el) => (el.textContent = "LongRestaurantAndDishName".repeat(5)),
      );
    assert(
      await p
        .locator(".cards h3")
        .first()
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.closest("section").scrollWidth <=
              el.closest("section").clientWidth,
        ),
    );
    await inspect("results");
    await context.close();
    console.log(width, "checked");
  }
  assert.deepEqual(failures, []);
} finally {
  console.log(JSON.stringify(failures));
  await browser.close();
}
