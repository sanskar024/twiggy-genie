import os
from contextlib import asynccontextmanager

from fastapi.responses import JSONResponse
from mcp.server.fastmcp import Context, FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import StrictBool, StrictInt

from .commerce import catalog, effective, execute, previous_matches, search
from .store import accounts, engine, get, identify
from .contracts import Cart, Discovery, Menu, Order

hosts = [
    "127.0.0.1:*",
    "localhost:*",
    "testserver",
    os.getenv("RENDER_EXTERNAL_HOSTNAME", "localhost"),
]
server = FastMCP(
    "Twiggy Genie",
    stateless_http=True,
    json_response=True,
    transport_security=TransportSecuritySettings(
        allowed_hosts=hosts,
        allowed_origins=["http://localhost:*", "http://127.0.0.1:*"],
    ),
)


def call(ctx, op, x):
    token = ctx.request_context.request.headers["authorization"][7:]
    with engine.begin() as c:
        uid = identify(c, token)
        if op == "search":
            a = get(c, accounts, uid)
            rows = search(effective(a), x)
            repeats = previous_matches(c, a, rows) if x.get("personalize") else []
            if repeats:
                rank = {dish_id: i for i, dish_id in enumerate(repeats)}
                rows.sort(key=lambda d: rank.get(d["id"], len(rank)))
            rs = catalog()[0]
            return {
                "restaurants": [
                    {k: rs[i][k] for k in ("id", "name", "cuisine", "rating", "city")}
                    for i in dict.fromkeys(d["restaurant_id"] for d in rows)
                ],
                "results": rows if x.get("all_matches") else rows[:6],
                "reorder_id": repeats[0] if repeats else None,
                "reorder_ids": repeats if x.get("all_matches") else repeats[:6],
            }
        result = execute(c, uid, op, x)
        return {
            k: v
            for k, v in result.items()
            if k not in ("profile", "history", "messages", "trace", "mode", "guest")
        }


@server.tool()
def search_restaurants(
    ctx: Context,
    query: str = "",
    cuisine: str = "",
    max_price: int | None = None,
    min_rating: float = 0,
    max_eta: int = 10000,
    min_spice: int = 0,
    max_spice: int | None = None,
    diet: str = "",
    avoid: list[str] | None = None,
    all_matches: bool = False,
    personalize: bool = False,
    restaurant_name: str = "",
) -> Discovery:
    """Search the profile city for safe open restaurants and matching dishes. Prices in rupees, ETA in minutes."""
    args = {k: v for k, v in locals().items() if k != "ctx" and v is not None}
    return call(ctx, "search", args)


@server.tool()
def get_menu(ctx: Context, restaurant_id: str, max_price: int = 100000) -> Menu:
    """Eligible dishes for one restaurant, excluding closed or unsafe items."""
    return call(ctx, "menu", dict(restaurant_id=restaurant_id, max_price=max_price))


@server.tool()
def add_to_cart(
    ctx: Context,
    dish_id: str,
    quantity: StrictInt = 1,
    replace_id: str = "",
    allow_budget: StrictBool = False,
    switch: StrictBool = False,
    hard_cap: int | None = None,
) -> Cart:
    """Set absolute quantity, zero removes. replace_id swaps atomically. Require user consent before switch or allow_budget."""
    return call(
        ctx,
        "cart",
        dict(
            dish_id=dish_id,
            quantity=quantity,
            replace_id=replace_id,
            allow_budget=allow_budget,
            switch=switch,
            hard_cap=hard_cap,
        ),
    )


@server.tool()
def view_cart(ctx: Context) -> Cart:
    """Read current cart, version, total and active quote."""
    return call(ctx, "state", {})


@server.tool()
def preview_order(
    ctx: Context, address: str = "", allow_budget: StrictBool = False
) -> Cart:
    """Review the exact quote. Supply a delivery address if missing. Expires after five minutes."""
    if address:
        token = ctx.request_context.request.headers["authorization"][7:]
        with engine.begin() as c:
            uid = identify(c, token)
            p = get(c, accounts, uid, True)["profile"]
            if address != p.get("address"):
                execute(c, uid, "profile", dict(p, address=address))
    return call(ctx, "preview", dict(allow_budget=allow_budget))


@server.tool()
def place_order(
    ctx: Context, confirmation_id: str, approved: StrictBool, second: StrictBool = False
) -> Cart:
    """Only after explicit approval. If preview.second is true ask again before resubmitting same ID with second=true."""
    return call(
        ctx,
        "place",
        dict(confirmation_id=confirmation_id, approved=approved, second=second),
    )


@server.tool()
def track_order(ctx: Context, order_id: str) -> Order:
    """Get current order status."""
    return call(ctx, "track", dict(order_id=order_id))


@server.tool()
def cancel_order(ctx: Context, order_id: str) -> Order:
    """Cancel a placed or accepted order."""
    return call(ctx, "cancel", dict(order_id=order_id))


mcp_app = server.streamable_http_app()


@asynccontextmanager
async def lifespan(app):
    async with server.session_manager.run():
        yield


def attach(app):
    @app.middleware("http")
    async def guard(req, next_call):
        if req.url.path.startswith("/mcp"):
            h = req.headers.get("authorization", "")
            try:
                if not h.startswith("Bearer "):
                    raise ValueError()
                with engine.connect() as c:
                    identify(c, h[7:])
            except ValueError:
                return JSONResponse({"detail": "Bearer token required"}, 401)
        return await next_call(req)

    app.mount("/", mcp_app)
