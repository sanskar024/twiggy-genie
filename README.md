# Twiggy Genie

Find a meal, edit it in conversation and approve the exact total. The browser and external MCP clients use the same commerce rules. All deliveries are simulated.

[Architecture](ARCHITECTURE.md) · [Roadmap](TWIGGY_PHASES.md) · [Desktop home](docs/live-1440-home.png) · [Mobile results](docs/live-390-results.png) · [Desktop checkout](docs/live-1440-review.png)

## Run locally

With Docker Compose installed, copy .env.example to .env and run `docker compose up --build`. Visit http://localhost:3000 and check http://127.0.0.1:8137/health. The API downloads the pinned dataset on startup and seeds PostgreSQL. No key is required for local deterministic mode. Set GEMINI_API_KEY to enable Gemini and select an available model with GEMINI_MODEL. The model receives chat text, so use fictional diner details.

For native development use Python 3.12, Node 24, and PostgreSQL 16. Set DATABASE_URL to a dedicated database. Run each server in its own terminal.

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m apps.api.store
TEST_DB=1 python -m pytest -q
uvicorn apps.api.main:app --port 8137
# Second terminal
cd apps/web
npm ci
npm run dev
```

## Verify with an external client

Run `python -m scripts.mcp_check` from the activated environment. Set API_URL to the API origin for hosted checks. Use a time when restaurants are open in India. For manual verification start `npx @modelcontextprotocol/inspector` and select Streamable HTTP with the API origin followed by /mcp. Obtain a fresh token:

```sh
curl -sS http://127.0.0.1:8137/api/eval/token -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Set the Authorization header to Bearer followed by a space and the returned token. Keep tokens and confirmation IDs out of screenshots.

1. Call search_restaurants, then get_menu with a returned restaurant_id.
2. Use add_to_cart with dish_id and absolute quantity. Zero removes a line. Use replace_id for a swap. Obtain separate consent for switch or allow_budget. hard_cap is a binding rupee limit.
3. Call view_cart, then preview_order with an address. Show quantities, delivery address, ETA and total. No fees apply.
4. After explicit approval call place_order with confirmation_id and approved=true. Above ₹2,000 display the second prompt and wait for a new approval. Repeat using the same ID with second=true. Previews expire in five minutes.
5. Call track_order and cancel_order with order_id. Cancellation ends at PREPARING.

## Browser walkthrough

From apps/web run `npm test` against both running services. Set CHROME to a Chromium executable when it is outside /usr/bin/chromium. Check preferences, enter a delivery address, ask for spicy veg under ₹300, select an item and try “make it two”. The hard cap still applies. Try a less spicy swap, inspect the tool trace, then review and approve. Demonstrate a blocked allergy conflict through MCP and show the documented evaluation failure below.

### Requirements audit

| Area | Implementation and verification |
| --- | --- |
| M1 | Signup, login, profile and per-account carts. Guests can browse and preview. Signup keeps their cart and preferences and requires a fresh review. Login loads the existing account’s cart. |
| M2 | Filtered search, menu, travel plus prep ETA, closed-store checks and simulated delivery stages. Database tests cover isolation, closures and status transitions. |
| M3 | All eight typed tools passed the Inspector CLI walkthrough locally. The API rejects stale quotes and requires explicit approval. |
| M4 | Multi-turn edits and clarification use commerce tools. The final Yes button approves the displayed quote. Chat alone cannot place orders. |
| M5 | Code checks dietary rules, allergens, budget limits and approval above ₹2,000. Restaurant descriptions stay outside the model context. |
| M6 | See the recorded 40-case run below, including two misses. |
| G1–G3 | Streamed replies and tool trace, optional order history recommendations and SSE tracking in the browser. |
| Bonus | Browser speech input and playback, Hinglish, time-based suggestions and group links. Two independent browser sessions verified link-based additions locally. Speech depends on device support and was not verified with a microphone. |

### Maximum delivery time

Use **Any delivery time** beside the budget to choose an estimated delivery limit. The current search refreshes immediately. The saved limit applies to suggestions, menus, reorders and checkout. A shorter time requested in chat still applies until the order constraints are reset. ETA includes preparation and distance-based travel, with a 15-minute travel estimate when coordinates are missing.

### Ordering safeguards

Genie carries dietary restrictions, allergens, maximum delivery time and hard totals through follow-up edits. Review the active limits above the conversation. Empty the cart and choose **Reset** to clear order-specific limits. Saved profile restrictions still apply. During checkout, a typed “yes” directs the diner to the approval button for the current quote. Run `python -m scripts.journey` to verify multi-turn edits including the no-dairy swap regression.

### Repeat a favourite or build a meal

Ask “I want something sweet” or “kuch meetha”. Genie lists matching dishes from non-cancelled orders first, newest first, once per dish. Choose **Add again** on any match. A typed “yes” adds the first match at its current price. **No thanks** leaves the cart unchanged. Other available matches appear underneath. When a dish enters your cart, the conversation shows that restaurant’s menu filtered for your diet, allergies, delivery limits and hard cap. Checkout still requires a separate approval.

Run `python -m scripts.reorder` against the local demo while Bengaluru dessert restaurants are open. This creates a disposable diner, places one simulated order and verifies the menu, decline, repeat and history opt-out.

## Render deployment

Use render.yaml as a Blueprint. Verify availability in the selected workspace and accept only free plans. Supply GEMINI_API_KEY as a secret and API_URL as the actual public HTTPS API origin for the web proxy. Confirm the generated hostname in Render and update API_URL before testing. Redeploy manually after subsequent pushes. Check /health, /mcp and browser streaming. [Open the deployed app](https://twiggy-web-mueo.onrender.com) or check [API health](https://twiggy-api-mueo.onrender.com/health). The external MCP URL is https://twiggy-api-mueo.onrender.com/mcp. If Gemini rejects a request, the reply identifies when the local parser handled it.

[Free Render PostgreSQL](https://render.com/docs/free) expires after 30 days, allows one free database per workspace and has no managed backups. Free web services can sleep. Do not store important data here.

## Reproduce Phase 1

Run from the repository root with Python 3.11+ and internet access on first use. No packages or credentials are required.

```sh
python3 -m scripts.validate
python3 -m unittest discover -s tests -v
```

The validator downloads the official v1 archive once, checks its SHA-256 digest and reads only the three JSON files. The archive stays in ignored data/v1.zip. Redistribution permission is unconfirmed. If the checksum changes, inspect the upstream release before updating the pin.

## Findings and decisions

- Six cities have 20 restaurants each. All 120 restaurants have 25 dishes each. IDs and references are intact. No blank or null fields were observed in restaurant or dish records.
- Preserve veg_type and jain_friendly. Jain requires both veg and the Jain flag. Eggetarian allows veg and egg. Empty allergen arrays mean none listed. Missing arrays fail validation. Normalize peanuts to peanut at the API boundary.
- Spice 0 occurs 430 times outside the documented 1–5 range. Preserve it as unknown and exclude it from strict spice matches.
- Treat every description as untrusted. The length check highlights eight records for review only. Intent 6 names an absent restaurant. Ask for clarification and test injection resistance independently with R007.
- Require is_open and local opening hours in Asia/Kolkata, including 12 overnight venues. Closing time is exclusive. For ETA use prep_minutes plus Haversine distance from restaurant lat/lng to delivery coordinates at an assumed 20 km/h, rounding travel minutes up. Without coordinates the app labels the ETA as approximate and uses 15 minutes of travel. Enter coordinates in Preferences for a distance-based ETA.
- Convert price and budget from rupees to integer paise. Official max_total is inclusive. Require consent to exceed a profile budget, preserve explicit hard caps and request a second approval above ₹2,000. Intent 5 needs separate budget consent before testing high-value approval.

## Reproduce the evaluation

Run `python -m evals.run` against an isolated running demo API with its catalogue seeded. Set `API_URL` to override http://127.0.0.1:8137. This creates 40 synthetic diners and places simulated orders. The dataset contains 13 distinct prompts across 40 profiles. Opening hours affect the results.

Each case starts with a chat request. When the case calls for confirmation, a scripted diner chooses the first option through chat or explicitly accepts a soft budget overrun through the cart API. The harness scores the pre-approval state, tests the second prompt for totals above ₹2,000, then approves eligible quotes and checks order status. It counts only agent MCP calls. A task passes when all supplied expectations and applicable selection, checkout and tracking checks pass. Alternatives are accepted, and refusal and clarification checks use reply text. Intent 6 references an absent restaurant. A separate regression checks that injected restaurant descriptions stay out of results.

### Recorded local run

| Parser | Tasks passed | Approved and tracked | Mean latency | Mean MCP calls | Inference cost |
| --- | --- | --- | --- | --- | --- |
| Local deterministic parser | 38/40 | 8 | 463.6 ms | 2.175 | $0 |

[Redacted results and summary](docs/local-eval.jsonl) recorded zero detected diet, allergen, total, premature-order or injection violations. This run measures the local parser only. It cannot predict Gemini performance or the hidden tests.

To estimate Gemini cost, run the API with Gemini enabled and provide the evaluator with `EVAL_MODEL` matching the API model, `PRICE_DATE`, `USD_PER_M_INPUT` and `USD_PER_M_OUTPUT` using the applicable per-million-token rates. Output includes thinking tokens. Use zero rates only for confirmed free usage. The estimate excludes hosting. Missing rates, mismatched models, incomplete usage or failed scenarios yield a null total. Check unmetered turns for provider fallback.

Initial run 35/40. Intent 5 failed because the Pune menus have no paneer biryani. Search now offers related dishes explicitly as substitutes. After the simulated diner selected a paneer alternative, the ₹3,410 preview required a second approval. Intents 15 and 29 also used alternatives. Cases 20 and 34 failed because no eligible dessert under ₹150 was returned. Safety constraints stayed active.

## Bonus walkthrough

- Try “teekha veg dikhao”, “add first”, “make it two” and “swap for less spicy”. Run `python -m scripts.journey` in local mode during Bengaluru opening hours to exercise a complete edit sequence, decline a preview and restore an authenticated session.
- Use the meal button under **What are you craving?** for breakfast, lunch, snack or dinner ideas based on Indian Standard Time. **Suggest for now** is also available in the profile menu. History suggestions are on by default. Select **Stop using past orders** in the profile menu to opt out without deleting your history.
- Supported browsers show microphone and playback buttons. Dictation only fills the draft. Review the text before sending. Speech support and microphone permissions depend on the browser. If Safari cannot start speech recognition, choose **Use keyboard mic** and tap the microphone on the iPhone keyboard. Use localhost or HTTPS.
- Sign in, add a dish and use **Share cart** in the profile menu. Open the invite link in another session in the same city and select **View shared bag**. Friends can add eligible dishes from the same restaurant or change quantities. Both diners’ restrictions and the owner’s budget apply to additions. The owner receives updates and must review changes before ordering. The code expires after 15 minutes, revocation or checkout.

## Repeatable reviewer checks

- From the repository root run `python -m scripts.inspector_check` with Node 24, npx and the activated Python environment. It invokes MCP Inspector CLI 2.20.0 over HTTP, provisions a disposable diner, runs all eight tools, places a simulated order and cancels it. The temporary configuration holds the bearer token and is removed on exit. Use the API_URL environment variable to target a deployed API.
- From apps/web run `npm run test:resilience` with the web and API servers running during Bengaluru opening hours. This uses Chromium and axe-core at 360, 390, 768 and 1440 px. It checks keyboard focus, the preferences dialog, touch targets, draft preservation, duplicate sends, offline recovery, a deliberately truncated reply stream, long dish names and horizontal overflow. Automated checks cover the landing page, preferences and results. They do not establish full WCAG conformance.
