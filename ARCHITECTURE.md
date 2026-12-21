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

PostgreSQL stores keyed JSON records for accounts, sessions, orders, dishes, restaurants and invitations. Each account owns a cart, version and at most one current quote. A transaction locks the owner row before mutation. Cart edits discard the quote. Validation runs again before placing the order. The same transaction inserts the order, clears the cart and consumes the confirmation. An exception rolls everything back. Prices in the source catalog and public totals are whole INR. Stored order totals use integer paise.

The menu cache is process-local and read-only after seeding. Restart the API after catalog changes. Restaurant descriptions never enter the model context. Only the last six conversation messages and the new request go to Gemini. The model proposes structured actions. It cannot call place_order. A client must collect explicit approval for the exact displayed quote. A bearer client is responsible for accurately representing user consent.

Order status derives from database creation time at 30-second demo intervals. Cancellation is terminal. EventSource reconnects to the latest snapshot. On a network error read the bag and last order before retrying. After a timeout never automatically resubmit an approval.

## Operations

Use one API worker per free instance. Check GET /health, the SDK check and a browser order after deployment. Keep keys in provider secrets. Watch database storage, free hours, cold-start latency and Gemini quotas. Roll back application code to the last verified commit if smoke tests fail. Preserve the database and review migrations before any schema rollback. This is a simulated ordering service with no payment processor or real deliveries.
