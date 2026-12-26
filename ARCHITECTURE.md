# Twiggy Genie architecture

```mermaid
flowchart LR
  D[Diner] --> W[Next.js]
  W -->|same-origin API proxy| A[FastAPI]
  A --> G[LangGraph]
  G -->|intent plan only| L[Gemini or local parser]
  G -->|per-user bearer| M[MCP Streamable HTTP]
  E[External client] --> M
  M --> C[Commerce transactions]
  A --> C
  C --> P[(PostgreSQL)]
```

## Trust and state

Passwords use Argon2id. Session tokens are random, expire after 24 hours and are stored by digest. Browser sessions use HttpOnly cookies with SameSite Lax and Secure on Render. The Next proxy forwards the selected headers to a configured API origin. External clients use bearer tokens. The evaluation endpoint provisions a new isolated identity for every request. Use synthetic delivery data for the demo.

Guest sessions cannot place orders. Signup copies the guest profile, bag and active limits into a new account without copying the quote. Login uses the existing account. Both actions retire the previous session. The public evaluation token endpoint creates isolated bearer identities authorized for simulated checkout without a password. Restrict that endpoint before connecting real fulfillment.

Shared links carry a random invitation in the URL fragment. The browser removes the fragment and submits the code in a POST body. The server verifies expiry, revocation and cart version. Additions must satisfy the visitor’s preferences and the owner’s commerce checks. An invite grants no approval rights.

PostgreSQL stores keyed JSON records for accounts, sessions, orders, dishes, restaurants and invitations. Each account owns a cart, version and at most one current quote. A transaction locks the owner row before mutation. Cart edits discard the quote. Validation runs again before placing the order. The same transaction inserts the order, clears the cart and consumes the confirmation. An exception rolls everything back. Prices in the source catalog and public totals are whole INR. Stored order totals use integer paise.

The menu cache is process-local and read-only after seeding. Restart the API after catalog changes. Restaurant descriptions never enter the model context. Only the last six conversation messages and the new request go to Gemini. The model proposes structured actions. It cannot call place_order. A client must collect explicit approval for the exact displayed quote. A bearer client is responsible for accurately representing user consent.

Order status derives from database creation time at 30-second demo intervals. Cancellation is terminal. EventSource reconnects to the latest snapshot. On a network error read the bag and last order before retrying. After a timeout never automatically resubmit an approval.

## Operations

Use one API worker per free instance. Check GET /health, the SDK check and a browser order after deployment. Keep keys in provider secrets. Watch database storage, free hours, cold-start latency and Gemini quotas. Roll back application code to the last verified commit if smoke tests fail. Preserve the database and review migrations before any schema rollback. This is a simulated ordering service with no payment processor or real deliveries.

## Order-specific safety rules

Before using MCP, Genie combines literal restrictions in the current message with the structured plan. Under the diner row lock it unions allergens, keeps the narrower diet and takes the minimum time and total limits. A changed rule invalidates the preview. The saved profile stays separate. The commerce layer applies the effective restrictions to discovery, menu reads, suggestions, replacements, cart additions, preview and placement. Existing items remain visible for removal when a new rule conflicts. A successful checkout or explicit reset with an empty cart clears the order rules.

An ambiguous selection asks for a dish or position. Unambiguous edits use the same authenticated tools available to external clients. External MCP search filters apply to the current query. External clients should put persistent allergies and diet in the token profile and send the hard total as hard_cap on cart additions.
