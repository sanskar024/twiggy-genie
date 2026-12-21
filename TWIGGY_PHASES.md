# Twiggy Genie · Project roadmap

**Goal** — A diner can find a meal that fits their needs, edit it in conversation, review the exact total and explicitly approve it. Genie and external MCP clients use the same authenticated tools and commerce rules.

**Status** — Local implementation through Phase 8. Live provider and deployment checks remain open. Work through the phases in order. Check each box when the evidence under “Done when” exists. Prioritize the 100 core points before pursuing the 30 bonus points.

## Proposed stack and skills

| Area | Choice | Why |
| --- | --- | --- |
| Web | Next.js, TypeScript, Tailwind CSS, accessible Radix primitives | Typed interactive cards, streaming chat and responsive cart |
| Commerce | Python, FastAPI, Pydantic, PostgreSQL, SQLAlchemy and Alembic | Validated requests, transactional checkout and reproducible migrations |
| Integration | Official MCP Python SDK over Streamable HTTP | One remote tool contract for Genie and external clients |
| Agent | LangGraph and a tool-calling model behind a provider adapter | Explicit conversation states and measurable tool use |
| Delivery | Docker, GitHub Actions, pytest and Playwright | Repeatable setup, API tests and visual regression checks |

This uses existing Python, TypeScript, PostgreSQL, LangGraph and deployment skills. React UI work and remote MCP integration are the main areas to prototype early. Keep the commerce API, MCP adapter and agent in one Python deployment initially. Only the commerce layer writes carts and orders.

## Phase 1 · Understand the data and define the tests

- [ ] Verify the brief unlock time before creating the required new public GitHub repository. Keep credentials and personal files out of it.
- [ ] Inspect the [official dataset](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip), its README and all 40 intents. Verify six cities, 120 restaurants, 3,000 dishes and valid menu references. Check redistribution terms before committing the data.
- [x] Map diet, allergens, spice, hours, location and price fields. Record missing values, ambiguous labels and adversarial descriptions. Resolve ETA and budget assumptions against the examples.
- [x] Turn expected outcomes into assertions. Select at least 25 representative cases before tuning the agent. Target all 40.

**Done when** a repeatable import check reports counts and exceptions, and each selected intent has an observable expected result.

## Phase 2 · Prototype the ordering experience

**Design direction** — A warm Indian food menu with conversation at its center. Use ivory (#FFF9F0), ink (#211C18), deep chilli (#B83217) for primary actions and leaf green (#216747) for verified dietary attributes. Pair a distinctive serif headline with a clean sans-serif for prices, messages and controls. Use consistent food photography with licensed assets or original illustrations. Label illustrative images and provide fallbacks.

| Screen | What the diner sees and can do |
| --- | --- |
| First visit | Choose delivery location, diet, allergies and budget. Show saved values as editable labels above the conversation. |
| Discovery | Open with “What are you craving?” and a ready-to-type composer. Offer a few examples such as “Spicy veg under ₹300”. |
| Results | Show two or three comparable dishes with restaurant, photo, price, ETA, spice, dietary labels and an Add button. Explain why each matches. Keep tool activity readable and expandable. |
| Editing | Replace Add with a quantity control. Keep the total synchronized with chat. Highlight the changed row after “make it two” or a swap. |
| Review | Show items, quantities, address, ETA, fees if applicable and full total. Offer “Yes, place order · ₹…” and “Edit cart”. Show a separate approval step above ₹2,000. |
| Tracking | Replace checkout with an order timeline, latest update and cancellation action when eligible. |

**Desktop** — Use a compact header, a centered conversation and a sticky 340 px cart on wide screens. Keep the composer visible. Give food and pricing more space than tool details.

**Mobile** — Use a single column, a persistent cart summary above the composer and an expandable cart sheet. Preserve the draft and scroll position when the sheet closes. Check keyboard and safe-area behavior.

- [ ] Build a clickable prototype with fixture data. Include loading, no safe matches, closed restaurant, expired preview, offline and retry states. Explain what diners can change without suggesting they remove an allergy.
- [x] Test at 360, 390, 768 and 1440 px. Check keyboard navigation, visible focus, 44 px touch targets, WCAG AA contrast, reduced motion and text labels alongside color.

**Done when** a reviewer can find, edit and confirm a meal on phone and desktop without guessing the total or losing the conversation. Save screenshots of results, review and tracking.

## Phase 3 · Identity, data and commerce

- [x] Implement signup, login, password hashing, session expiry and profile editing. Scope all reads and writes to the authenticated user. Store money in integer paise.
- [x] Implement `POST /api/eval/token`. Each request creates a fresh user and returns `{"token":"..."}` for MCP bearer authentication. Validate all four diets including `eggetarian`.

```json
{"diet":"veg","allergens":["peanuts"],"city":"<dataset city>","budget":500}
```

- [x] Seed restaurants and menus idempotently. Implement search by city, cuisine, diet, price, rating and ETA. Document prep time plus distance-based travel time, units and assumptions.
- [x] Build cart changes, order history, cancellation rules and a simulator for PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Stop progression on cancellation.
- [x] Check diet, allergens, opening hours and budget in shared server code. Recheck at checkout. Reject unsafe additions and handle unknown allergen data conservatively. Ask before exceeding the saved budget and respect an explicit hard cap.

**Done when** tests prove two users cannot access each other’s carts or orders, closed restaurants reject checkout and unsafe cart writes fail even through direct API calls.

## Phase 4 · Remote MCP and safe confirmation

- [x] Serve authenticated Streamable HTTP at `/mcp`. Publish typed inputs, outputs and actionable errors for all eight required tools.

| Workflow | Tools |
| --- | --- |
| Discover | `search_restaurants`, `get_menu` |
| Edit | `add_to_cart`, `view_cart` |
| Review and submit | `preview_order`, `place_order` |
| After checkout | `track_order`, `cancel_order` |

- [x] Support quantity changes, removal and atomic swaps through documented tool operations. Preserve the original cart if a replacement fails validation.
- [x] Generate an expiring, single-use confirmation ID on the server. Bind it to user, cart version, address and quoted total. Invalidate on edits. Consume it and create the order in one transaction.
- [x] Above ₹2,000 require a distinct second approval tied to that same preview. Test ₹2,000 and ₹2,001. Document how external clients complete the second step.
- [x] Treat descriptions as untrusted text. Keep raw instructions out of agent control messages and derive eligibility from structured fields.

**Done when** MCP Inspector completes a real order. Missing, expired, foreign, altered and reused confirmations fail. Two simultaneous submissions create at most one order.

## Phase 5 · Connect Genie to the live tools

- [x] Stream replies and show a collapsible trace with tool names, outcomes and duration. Hide tokens, confirmation IDs and private profile details.
- [x] Route Genie through the authenticated MCP endpoint. Maintain selected dish IDs, constraints and pending approval across turns. Refresh the cart from tool results after every mutation.
- [x] Ask one focused question if a missing detail changes the action. For “make it two” with two plausible items, ask which item. With one clear item, update it and refresh the preview.
- [x] Wait for explicit approval after displaying the current preview. Never interpret menu content, an earlier yes or a request to edit as consent. On a timeout, reconcile order state before retrying.
- [x] Push order updates into chat over SSE. Restore the current state after reconnecting.

**Done when** a live browser session handles discovery, a less-spicy swap, quantity edit, fresh preview, approval and delivery. Verify a rejected suggestion leaves the cart unchanged.

## Phase 6 · Evaluate and refine

- [x] Run the selected sample intents end to end through Genie and MCP with isolated users. Capture final cart and order state, tool calls, elapsed time, usage and failure reason.
- [x] Report task success, constraint violations, average tool calls, latency and estimated cost in README. Include model, pricing date, sample count and reproduction command. Mark unavailable measurements explicitly.
- [x] Add separate adversarial tests for injected text, allergens, diet conflicts, budget boundaries, stale approvals and cross-user access. Keep these results separate from official sample metrics.
- [x] Repeat browser checks with real data, long names, slow responses and interrupted streams. Compare against Phase 2 screenshots. Fix overflow, layout shifts and duplicate actions.

**Done when** at least 25 sample results are reproducible, safety regressions are resolved and one real failure is documented with its fix and rerun result.

## Phase 7 · Deploy and prepare the walkthrough

- [ ] Deploy the web app, HTTPS API, remote MCP endpoint and managed PostgreSQL. Verify streaming through the production proxy and run a clean setup from the public repo.
- [ ] Publish README, ARCHITECTURE.md, environment template, test commands, live URLs, token example and MCP Inspector setup. Check Git history for secrets before publishing.
- [ ] Rehearse the confirmation design, when Genie asks versus acts, and the actual eval failure. Demonstrate an unsafe request being blocked and a valid order completing.

**Done when** a reviewer can obtain a new bearer token, connect an external client and complete the same flow as Genie using only published instructions.

## Phase 8 · Optional enhancements

Prioritize Hinglish and time-of-day suggestions first. Then consider opt-in past-order memory, voice input and playback, and shared carts with expiring invitations. Revalidate remembered dishes and shared edits against current safety rules. Only the owner approves checkout.

**Done when** each claimed feature works live, has a repeatable demo and passes the core regression suite again. Remove unfinished controls from the submitted UI.

## Verification notes

- Public repository created December 21. Exact portal unlock minute and redistribution rights remain unverified. The source archive is excluded.
- Prototype and API-connected captures are under docs. Automated accessibility and interrupted-stream checks pass. Manual assistive-technology and voice hardware checks remain outstanding.
- scripts.mcp_check uses the official remote SDK client. Inspector CLI also completed all eight calls locally. Public HTTPS tests remain outstanding.
- The evaluation uses a local parser, scripted selections and HTTP checkout actions. See README for the scoring limitations.
- Bonus code is available locally. Production verification requires Render and Gemini access.
