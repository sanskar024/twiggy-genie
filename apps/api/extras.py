"""Optional personalized suggestions and limited, revocable cart access."""

from time import time

from fastapi import Request

from .commerce import basket, dish, effective, execute, now, search
from .store import (
    accounts,
    check,
    digest,
    engine,
    get,
    identify,
    invites,
    key,
    orders,
    put,
)


def suggest(c, a):
    p = effective(a)
    hour = now().hour
    meal, words = next(
        (m, w)
        for end, m, w in [
            (11, "breakfast", ("dosa", "idli", "poha")),
            (16, "lunch", ("rice", "biryani", "dal")),
            (18, "snack", ("chaat", "sandwich", "samosa")),
            (24, "dinner", ("paneer", "roti", "curry")),
        ]
        if hour < end
    )
    options = search(p, {})
    ids = set()
    a.pop("reorder_id", None)
    a.pop("menu_name", None)
    a.pop("discovery", None)
    if a.get("remember", True):
        for oid in a["history"][:10]:
            o = get(c, orders, oid)
            if not o.get("cancelled"):
                ids.update(d["id"] for d in o["items"])
    options.sort(
        key=lambda d: (
            d["id"] not in ids,
            not any(w in d["name"].lower() for w in words),
        )
    )
    a["results"] = options[:3]
    a["pending_count"] = 1
    a["messages"] += [
        "Suggestions for " + meal,
        (
            "Here are options for "
            + meal
            + (". Prioritizing past orders." if ids else ".")
        )
        if options
        else "No safe matches available right now.",
    ]


def share(c, uid, x):
    op = x.get("op")
    if op in ("create", "revoke"):
        a = get(c, accounts, uid, True)
        check(a["password"], "Sign in to invite someone.")
        code = key()
        a["invite"] = digest(code) if op == "create" else None
        put(c, accounts, uid, a)
        if op == "create":
            put(c, invites, digest(code), dict(owner=uid, expires=time() + 900))
            return {"code": code}
        return {}
    code = digest(x.get("code", ""))
    invite = get(c, invites, code)
    check(invite and invite["expires"] > time(), "Invitation unavailable or expired.")
    owner = invite["owner"]
    a = get(c, accounts, owner, True)
    check(a.get("invite") == code, "Invitation revoked.")
    check(op in ("read", "edit"), "Only the owner can review or place orders.")
    if op == "edit":
        check(x.get("version") == a["version"], "Bag changed. Refresh before editing.")
        i = x.get("dish_id")
        check(a["cart"], "Ask the owner to start the bag first.")
        n = x.get("quantity")
        check(i in a["cart"] or n == 1, "Add one serving first.")
        if n:
            dish(i, effective(get(c, accounts, uid)))
        return {
            k: v
            for k, v in execute(c, owner, "cart", dict(dish_id=i, quantity=n)).items()
            if k in ("version", "items", "total")
        }
    bag = basket(a, False)
    if bag["items"]:
        visitor = effective(get(c, accounts, uid))
        rid = bag["items"][0]["restaurant_id"]
        menu = search(visitor, {"restaurant_id": rid})
        eligible = {d["id"] for d in search(effective(a), {"restaurant_id": rid})}
        bag["menu"] = [
            dict(id=d["id"], name=d["name"], price=d["price"])
            for d in menu
            if d["id"] in eligible and d["id"] not in a["cart"]
        ]
    return bag


def install(app, bearer):
    @app.post("/api/features/{feature}")
    def extras(feature: str, req: Request, body: dict):
        check(feature in ("suggest", "memory", "share"), "Unknown feature")
        check(req.headers.get("x-twiggy") == "1", "Missing request header")
        with engine.begin() as c:
            uid = identify(c, bearer(req))
            if feature == "share":
                return share(c, uid, body)
            a = get(c, accounts, uid, True)
            if feature == "suggest":
                suggest(c, a)
            if feature == "memory":
                a["remember"] = body.get("enabled") is True
                if not a["remember"]:
                    a.pop("reorder_id", None)
                    if not a.get("menu_name"):
                        a["results"] = []
            put(c, accounts, uid, a)
            return execute(c, uid, "state", {})
