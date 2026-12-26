import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => {
    window.sessions = [];
    window.SpeechRecognition = class {
      start() {
        this.active = true;
        window.sessions.push(this);
      }
      abort() {
        this.active = false;
        this.onerror();
        this.onend();
      }
      speak(transcript) {
        this.onresult({ results: [[{ transcript }]] });
      }
    };
  });
  const state = {
    mode: "Local demo", guest: true, items: [], results: [], messages: [],
    profile: { city: "Bengaluru", diet: "veg", budget: 500, address: "", allergies: "" },
    total: 0, history: [], trace: [],
  };
  const sent = [];
  await page.route("**/api/**", (route) => {
    if (route.request().url().endsWith("/chat")) {
      sent.push(route.request().postDataJSON().text);
      return route.fulfill({ body: "data: " + JSON.stringify(state) + "\n\n" });
    }
    return route.fulfill({ json: state });
  });
  await page.goto(process.env.WEB_URL || "http://localhost:3000");
  const mic = page.getByLabel("Dictate message");
  const draft = page.getByLabel("Message Twiggy Genie");
  const inactive = async () => {
    await mic.waitFor();
    assert.ok(await page.evaluate(() => sessions.every((s) => !s.active)));
  };
  await mic.click();
  await page.evaluate(() => sessions[0].speak("pizza"));
  await inactive();
  assert.equal(await draft.inputValue(), "pizza");
  await mic.click();
  await page.getByLabel("Send message").click();
  await inactive();
  await page.waitForFunction(() => document.querySelector("textarea").value === "");
  await mic.click();
  await page.evaluate(() => sessions[1].speak("late result"));
  assert.equal(await draft.inputValue(), "");
  await draft.fill("dosa");
  await draft.press("Enter");
  await inactive();
  await mic.click();
  await page.getByLabel("Stop dictation").click();
  await inactive();
  assert.deepEqual(sent, ["pizza", "dosa"]);
  console.log("Dictation, Send, Enter, restart, stale results and manual stop passed.");
} finally {
  await browser.close();
}
