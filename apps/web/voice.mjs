import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";

const safari = !!process.env.WEBKIT;
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: process.env.CHROME || "/usr/bin/chromium",
      args: ["--no-sandbox"],
    });
try {
  const page = await browser.newPage(safari ? devices["iPhone 13"] : {});
  page.setDefaultTimeout(6000);
  await page.addInitScript(() => {
    window.sessions = [];
    Object.defineProperty(window, "SpeechRecognition", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      configurable: true,
      value: class {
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
      },
    });
  });
  const state = {
    mode: "Local demo",
    guest: true,
    items: [],
    results: [],
    messages: [],
    profile: {
      city: "Bengaluru",
      diet: "veg",
      budget: 500,
      address: "",
      allergies: "",
    },
    total: 0,
    history: [],
    trace: [],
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
  await page.waitForFunction(
    () => document.querySelector("textarea").value === "",
  );
  await mic.click();
  await page.evaluate(() => sessions[1].speak("late result"));
  assert.equal(await draft.inputValue(), "");
  await draft.fill("dosa");
  await draft.press("Enter");
  await inactive();
  await mic.click();
  await page.getByLabel("Stop dictation").click();
  await inactive();
  await mic.click();
  await page.evaluate(() => sessions.at(-1).onstart());
  await page.getByText(/Listening… Tap/).waitFor();
  await page.evaluate(() => sessions.at(-1).onerror({ error: "not-allowed" }));
  await page
    .getByText(safari ? /Website Settings/ : /Allow microphone access/)
    .waitFor();
  await page.getByText("Use keyboard mic").click();
  assert.ok(await draft.evaluate((el) => document.activeElement === el));
  await draft.fill("one");
  await mic.click();
  await page.evaluate(() => sessions.at(-1).speak("coffee"));
  await inactive();
  assert.equal(await draft.inputValue(), "one coffee");
  await page.clock.install();
  await mic.click();
  await page.clock.fastForward(16000);
  await inactive();
  await page.getByText(/couldn’t start/).waitFor();
  await page.evaluate(() => delete window.webkitSpeechRecognition);
  await mic.click();
  await page.getByText(/Tap the microphone on your keyboard/).waitFor();
  assert.ok(await draft.evaluate((el) => document.activeElement === el));
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.deepEqual(sent, ["pizza", "dosa"]);
  console.log(
    "Dictation, Send, Enter, restart, stale results and manual stop passed.",
  );
} finally {
  await browser.close();
}
