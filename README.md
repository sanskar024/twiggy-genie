# Twiggy Genie

A conversational meal ordering project for India AI Open. This first milestone validates the menu and tests the scoring rules before agent tuning. See [the roadmap](TWIGGY_PHASES.md) for subsequent milestones.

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
| Local deterministic parser | 38/40 | 344 ms | 1.775 | 0 |

This measures the supplied expectation flags with scripted actions. It does not establish task success for Gemini or the hidden tests. Gemini usage, pricing date and cost are unavailable. Refusal/clarification checks use reply text. Intent 6 covers the missing restaurant, with injection tested separately.

Initial run 35/40. Intent 5 failed because the Pune menus have no paneer biryani. Search now offers related dishes explicitly as substitutes. After the simulated diner selected a paneer alternative, the ₹3,410 preview required a second approval. Intents 15 and 29 also used alternatives. Cases 20 and 34 failed because no eligible dessert under ₹150 was returned. Safety constraints stayed active.
