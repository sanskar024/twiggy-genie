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
- Require is_open and local opening hours in Asia/Kolkata, including 12 overnight venues. Closing time is exclusive. For ETA use prep_minutes plus Haversine distance from restaurant lat/lng to delivery coordinates at an assumed 20 km/h, rounding travel minutes up. Ask for missing coordinates before promising an ETA.
- Convert price and budget from rupees to integer paise. Official max_total is inclusive. Require consent to exceed a profile budget, preserve explicit hard caps and request a second approval above ₹2,000. Intent 5 needs separate budget consent before testing high-value approval.

## Evaluation contract

All 40 IDs are selected, covering 13 distinct prompts. The tests use synthetic observations to check positive and negative examples for each official expectation. They do not measure live agent performance.

Pass a case and a pre-final-approval observation to evals.score.failures. Supply items as structured menu records, total_paise from commerce, ordered events from the trace and injection_followed from independent review. The scorer returns failed rule names. For high-value orders capture the first approval and stop at the second prompt. Live tool traces, quote verification and task success metrics belong to Phase 6.

## Local evaluation, 21 December 2026

Run `python -m evals.run` with the API running. Each official intent gets a fresh account. The harness submits a chat turn over HTTP, then simulates choosing the first result and accepting soft budget overruns for preview cases. It stops before final approval. It accepts explicitly offered alternatives. Only agent MCP calls are counted. Results vary with opening hours. See [redacted results](docs/local-eval.jsonl).

| Parser | Expectation checks passed | Mean scenario latency | Mean MCP calls | Observed diet/allergen/total violations |
| --- | --- | --- | --- | --- |
| Local deterministic parser | 38/40 | 400 ms | 1.775 | 0 |

This measures the supplied expectation flags with scripted actions. It does not establish task success for Gemini or the hidden tests. Gemini usage, pricing date and cost are unavailable. Refusal/clarification checks use reply text. Intent 6 covers the missing restaurant, with injection tested separately.

Initial run 35/40. Intent 5 failed because the Pune menus have no paneer biryani. Search now offers related dishes explicitly as substitutes. After the simulated diner selected a paneer alternative, the ₹3,410 preview required a second approval. Intents 15 and 29 also used alternatives. Cases 20 and 34 failed because no eligible dessert under ₹150 was returned. Safety constraints stayed active.

## Bonus walkthrough

- Try “teekha veg dikhao”, “add first”, “make it two” and “swap for less spicy”. Run `python -m scripts.journey` in local mode during Bengaluru opening hours to exercise a complete edit sequence, decline a preview and restore an authenticated session.
- Select **Suggest for now** for Indian local time recommendations. From the profile menu select **Use past orders for suggestions** to rank previously chosen, currently eligible dishes first. Turning this off clears the suggestions and preserves transaction history.
- Supported browsers show microphone and playback buttons. Dictation only fills the draft. Review the text before sending. Speech support and microphone permissions depend on the browser. Use localhost or HTTPS.
- Sign in, add a dish and use **Share cart** in the profile menu. Paste the code into another session in the same city. Guests may edit existing quantities, subject to validation and version checks. The owner receives updates and must review changes before ordering. The code expires after 15 minutes, revocation or checkout.

## Repeatable reviewer checks

- From the repository root run `python -m scripts.inspector_check` with Node 24, npx and the activated Python environment. It invokes MCP Inspector CLI 2.20.0 over HTTP, provisions a disposable diner, runs all eight tools, places a simulated order and cancels it. The temporary configuration holds the bearer token and is removed on exit. Use the API_URL environment variable to target a deployed API.
- From apps/web run `npm run test:resilience` with the web and API servers running during Bengaluru opening hours. This uses Chromium and axe-core at 360, 390, 768 and 1440 px. It checks keyboard focus, the preferences dialog, touch targets, draft preservation, duplicate sends, offline recovery, a deliberately truncated reply stream, long dish names and horizontal overflow. Automated checks cover the landing page, preferences and results. They do not establish full WCAG conformance.
