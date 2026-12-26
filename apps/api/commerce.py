import os
import time
from datetime import datetime
from functools import lru_cache
from math import asin, ceil, cos, radians, sin, sqrt
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field
from sqlalchemy import select

from scripts.validate import ALLERGENS, CITIES, DIETS, is_open

from .store import accounts, check, dishes, engine, get, key, orders, put, restaurants


class Profile(BaseModel):
    city: str
    diet: str
    budget: int = Field(default=500, gt=0)
    address: str = Field(default="", max_length=300)
    allergies: str = ""
    delivery_minutes: int | None = Field(default=None, ge=1, le=240)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


def profile(p):
    p = p.copy()
    for k in ("lat", "lng", "delivery_minutes"):
        if p.get(k) == "":
            p[k] = None
    if "allergens" in p:
        check(
            isinstance(p["allergens"], list)
            and all(isinstance(a, str) for a in p["allergens"]),
            "Expected allergen list",
        )
        p["allergies"] = ", ".join(p["allergens"])
    p = Profile(**p).model_dump()
    check(p["city"] in CITIES and p["diet"] in DIETS, "Choose a listed city and diet.")
    names = {
        a.strip().lower().replace("peanuts", "peanut").replace(" ", "_")
        for a in p["allergies"].split(",")
        if a.strip()
    }
    check(
        names <= ALLERGENS,
        "Use comma-separated allergens from " + ", ".join(sorted(ALLERGENS)),
    )
    p["allergies"] = ", ".join(sorted(names))
    return p


@lru_cache
def catalog():
    with engine.connect() as c:
        return tuple(dict(c.execute(select(t)).all()) for t in (restaurants, dishes))


def now():
    return datetime.now(ZoneInfo("Asia/Kolkata"))


def estimate(r, p):
    lat, lng = p.get("lat"), p.get("lng")
    if lat is None or lng is None:
        return 15
    a = (
        sin(radians(lat - r["lat"]) / 2) ** 2
        + cos(radians(lat))
        * cos(radians(r["lat"]))
        * sin(radians(lng - r["lng"]) / 2) ** 2
    )
    return ceil(2 * 6371 * asin(sqrt(a)) * 3)


def safe(d, p):
    return (
        d["veg_type"] in DIETS[p["diet"]]
        and (p["diet"] != "jain" or d["jain_friendly"])
        and d.get("allergens") is not None
        and not set(d["allergens"]).intersection(p["allergies"].split(", "))
    )


def effective(a):
    """Intersect order-specific constraints with the saved diner profile."""
    p = a["profile"].copy()
    rules = a.get("rules", {})
    rank = ("jain", "veg", "eggetarian", "nonveg")
    p["diet"] = min(p["diet"], rules.get("diet", "nonveg"), key=rank.index)
    names = set(filter(None, p["allergies"].split(", ")))
    p["allergies"] = ", ".join(sorted(names.union(rules.get("avoid", []))))
    p["cap"] = rules.get("cap", 10**9)
    p["max_eta"] = min(p.get("delivery_minutes") or 10000, rules.get("max_eta", 10000))
    return p


def constrain(c, uid, avoid, diet, max_eta, cap):
    """Lock and tighten constraints before selecting or modifying a dish."""
    a = get(c, accounts, uid, True)
    rules = a.setdefault("rules", {})
    previous = rules.copy()
    if avoid:
        check(set(avoid) <= ALLERGENS, "Unknown allergen")
        rules["avoid"] = sorted(set(rules.get("avoid", [])) | set(avoid))
    if diet:
        rank = ("jain", "veg", "eggetarian", "nonveg")
        rules["diet"] = min(diet, rules.get("diet", "nonveg"), key=rank.index)
    if max_eta is not None:
        rules["max_eta"] = min(max_eta, rules.get("max_eta", 10000))
    if cap is not None:
        rules["cap"] = min(cap, rules.get("cap", cap))
    if rules != previous:
        invalidate(a)
        p = effective(a)
        a["results"] = [
            d
            for d in a["results"]
            if safe(d, p)
            and d["eta"] <= p["max_eta"]
            and d["price"] <= rules.get("cap", 10**9)
        ]
        put(c, accounts, uid, a)
    return a


def dish(i, p, strict=True):
    rs, ds = catalog()
    check(i in ds, "Unknown dish")
    d = ds[i]
    r = rs[d["restaurant_id"]]
    check(r["city"] == p["city"], "Choose a restaurant in your city.")
    check(
        not strict or is_open(r, now().time()),
        "Restaurant closed. Choose another restaurant.",
    )
    check(safe(d, p), "Diet or allergy conflict. Try another dish.")
    eta = d["prep_minutes"] + estimate(r, p)
    check(
        not strict or eta <= p.get("max_eta", 10000), "Exceeds requested delivery time."
    )
    return dict(d, restaurant=r["name"], eta=eta)


def search(p, f):
    rs, ds = catalog()
    check(not f.get("diet") or f["diet"] in DIETS, "Unknown diet")
    if f.get("avoid"):
        avoid = f["avoid"]
        f["avoid"] = profile(
            dict(p, allergies=avoid if isinstance(avoid, str) else ",".join(avoid))
        )["allergies"].split(", ")
    result = []
    for i, d in ds.items():
        r = rs[d["restaurant_id"]]
        if r["city"] != p["city"] or not safe(d, p) or not is_open(r, now().time()):
            continue
        if f.get("restaurant_id") and f["restaurant_id"] != r["id"]:
            continue
        if (
            f.get("restaurant_name")
            and f["restaurant_name"].casefold() not in r["name"].casefold()
        ):
            continue
        if f.get("cuisine") and f["cuisine"].lower() not in r["cuisine"].lower():
            continue
        if (
            f.get("query")
            and f["query"].lower() not in (d["name"] + " " + r["name"]).lower()
        ):
            continue
        if d["price"] > min(p.get("cap", 10**9), f.get("max_price", p["budget"])) or r[
            "rating"
        ] < f.get("min_rating", 0):
            continue
        if f.get("min_spice", 0) > d["spice_level"] or (
            "max_spice" in f and not 0 < d["spice_level"] <= f["max_spice"]
        ):
            continue
        if set(f.get("avoid", [])).intersection(d["allergens"]):
            continue
        if f.get("diet") and not safe(d, dict(p, diet=f["diet"])):
            continue
        row = dish(i, p, False)
        if row["eta"] <= min(p.get("max_eta", 10000), f.get("max_eta", 10000)):
            result.append(row)
    return sorted(result, key=lambda d: -d["rating"])


def previous_matches(c, a, rows):
    """Return distinct eligible dishes from non-cancelled orders, newest first."""
    if not a.get("remember", True) or not rows:
        return []
    matches = []
    eligible = {d["id"] for d in rows}
    for start in range(0, len(a["history"]), 25):
        ids = a["history"][start : start + 25]
        batch = dict(c.execute(select(orders).where(orders.c.id.in_(ids))).all())
        for oid in ids:
            order = batch.get(oid)
            if order and not order.get("cancelled"):
                for line in order["items"]:
                    if line["id"] in eligible:
                        matches.append(line["id"])
                        eligible.remove(line["id"])
                        if not eligible:
                            return matches
    return matches


def rank_previous(c, a, rows):
    repeats = previous_matches(c, a, rows)
    rank = {dish_id: i for i, dish_id in enumerate(repeats)}
    rows.sort(key=lambda d: rank.get(d["id"], len(rank)))
    return repeats


def refresh_delivery(c, a):
    p = effective(a)
    limit = p["max_eta"]
    if a["cart"]:
        check(
            all(i["eta"] <= limit for i in basket(a, False)["items"]),
            "A cart item takes longer. Remove it or choose a longer delivery time.",
        )
    filters = a.get("discovery")
    if filters is not None:
        rows = search(p, filters.copy())
        repeats = rank_previous(c, a, rows)
        if repeats:
            a["reorder_id"] = repeats[0]
            a["reorder_ids"] = repeats
        a["results"] = rows
    elif a["cart"]:
        rid = catalog()[1][next(iter(a["cart"]))]["restaurant_id"]
        a["menu_name"] = catalog()[0][rid]["name"]
        a["results"] = search(p, {"restaurant_id": rid, "max_price": 100000})
    else:
        a["results"] = favourites(p)
        a["pending_count"] = 1
    if a["messages"]:
        label = f"Within {limit} minutes" if limit < 10000 else "Any delivery time"
        message = (
            "Updated matches by estimated delivery time."
            if a["results"]
            else "No matches. Try a longer delivery time or another dish."
        )
        a["messages"] = (a["messages"] + [label, message])[-60:]
        a["trace"] = []


def favourites(p):
    """Choose distinct dishes for the opening cards from the eligible menu."""
    menu = search(p, {})
    picks = {}
    for term in ("chilli paneer", "paneer butter", "dal ", ""):
        for row in menu:
            name = row["name"].split(" (")[0].lower()
            if name not in picks and name.startswith(term):
                picks[name] = row
                if len(picks) == 3:
                    return list(picks.values())
                if term:
                    break
    return list(picks.values())


def status(o):
    if o.get("cancelled"):
        return "CANCELLED"
    return ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"][
        min(4, int((time.time() - o["created"]) / 30))
    ]


def summary(o):
    return dict(id=o["id"], status=status(o), total=o["total"] // 100)


def invalidate(a):
    a["version"] += 1
    a.pop("preview", None)


def basket(a, strict=True):
    items = [
        dict(dish(i, effective(a) if strict else a["profile"], strict), quantity=n)
        for i, n in a["cart"].items()
    ]
    total = sum(d["quantity"] * d["price"] for d in items)
    cap = a.get("rules", {}).get("cap")
    check(
        not strict or cap is None or total <= cap,
        "Over the hard limit. Choose a cheaper meal.",
    )
    return dict(
        items=items,
        total=total,
        version=a["version"],
    )


def execute(c, uid, op, x):
    a = get(c, accounts, uid, True)
    p = effective(a)
    if op in ("search", "menu"):
        return {"results": search(p, x)[:25]}
    if op in ("profile", "reset_constraints", "cart", "place"):
        a.pop("reorder_id", None)
        a.pop("menu_name", None)
    timing_only = op == "profile" and set(x) == {"delivery_minutes"}
    if op in ("profile", "reset_constraints", "cart", "place") and not timing_only:
        a.pop("discovery", None)
    if op == "profile":
        a["profile"] = profile({**a["profile"], **x})
        a["results"] = []
        invalidate(a)
        if timing_only:
            refresh_delivery(c, a)
        basket(a)
    elif op == "reset_constraints":
        check(not a["cart"], "Empty your cart first.")
        a.pop("rules", None)
        a.pop("pending_cap", None)
        a["results"] = favourites(effective(a))
        a["pending_count"] = 1
        invalidate(a)
    elif op == "cart":
        i = x.get("dish_id")
        check(type(i) == str and i in catalog()[1], "Unknown dish")
        check(
            x.get("hard_cap") is None
            or type(x["hard_cap"]) == int
            and x["hard_cap"] > 0,
            "Invalid cap",
        )
        n = x.get("quantity", 1)
        check(type(n) == int and 0 <= n <= 100, "Quantity must be 0 to 100.")
        if n:
            d = dish(i, p)
            if x.get("replace_id"):
                check(x["replace_id"] in a["cart"], "Item no longer in cart")
                del a["cart"][x["replace_id"]]
            if any(
                catalog()[1][k]["restaurant_id"] != d["restaurant_id"]
                for k in a["cart"]
            ):
                check(
                    x.get("switch") is True,
                    "Switch restaurants? This clears the current bag.",
                )
                a["cart"] = {}
            a["cart"][i] = n
            total = basket(a)["total"]
            cap = min(
                (
                    v
                    for v in (
                        x.get("hard_cap"),
                        a.get("cap"),
                        a.get("pending_cap"),
                        a.get("rules", {}).get("cap"),
                    )
                    if v is not None
                ),
                default=None,
            )
            check(
                not cap or total <= cap, "Over the hard limit. Choose a cheaper meal."
            )
            check(
                total <= p["budget"] or x.get("allow_budget") is True,
                "Over your saved budget. Approve this change?",
            )
            if cap:
                a["cap"] = cap
        else:
            a["cart"].pop(i, None)
        if a["cart"]:
            rid = catalog()[1][next(iter(a["cart"]))]["restaurant_id"]
            a["menu_name"] = catalog()[0][rid]["name"]
            a["results"] = search(p, {"restaurant_id": rid, "max_price": 100000})
            a["pending_count"] = 1
            a["welcomed"] = True
        if not a["cart"]:
            a.pop("cap", None)
            a.pop("pending_cap", None)
        invalidate(a)
    elif op == "dismiss":
        invalidate(a)
    elif op == "preview":
        check(
            a["cart"] and p.get("address", "").strip(),
            "Add items and a delivery address first.",
        )
        b = basket(a)
        check(
            b["total"] <= p["budget"] or x.get("allow_budget") is True,
            "Over your saved budget. Approve this change?",
        )
        a["preview"] = dict(
            confirmation_id=key(),
            version=a["version"],
            address=p["address"],
            total=b["total"],
            eta=max(i["eta"] for i in b["items"]),
            expires=time.time() + 300,
            second=False,
        )
    elif op == "place":
        check(a["password"] or a.get("evaluation"), "Sign in before placing an order.")
        q = a.get("preview")
        check(
            q
            and x.get("confirmation_id") == q["confirmation_id"]
            and q["expires"] > time.time()
            and q["version"] == a["version"]
            and p["address"] == q["address"],
            "Preview expired or changed. Review again.",
        )
        check(
            x.get("approved") is True and x.get("second", False) is q["second"],
            "Explicit approval required for this step.",
        )
        b = basket(a)
        check(
            b["total"] == q["total"] and (not a.get("cap") or b["total"] <= a["cap"]),
            "Total changed. Review again.",
        )
        if q["total"] > 2000 and not q["second"]:
            q["second"] = True
        else:
            oid = key()
            put(
                c,
                orders,
                oid,
                dict(
                    id=oid,
                    user=uid,
                    items=b["items"],
                    address=q["address"],
                    created=time.time(),
                    total=q["total"] * 100,
                ),
            )
            a.pop("invite", None)
            a.pop("rules", None)
            a["results"] = []
            a["history"].insert(0, oid)
            a["cart"] = {}
            a.pop("cap", None)
            a.pop("pending_cap", None)
            invalidate(a)
    elif op in ("cancel", "track"):
        oid = x["order_id"]
        o = get(c, orders, oid, True)
        check(o and o["user"] == uid, "Order unavailable")
        if op == "cancel":
            check(status(o) in ("PLACED", "ACCEPTED"), "Cancellation window closed")
            o["cancelled"] = True
            put(c, orders, oid, o)
        return summary(o)
    elif op != "state":
        raise ValueError("Unknown operation")
    # Keep the displayed order available for conversational edits like “add first”.
    if not a["messages"] and (op == "profile" or not a.get("welcomed")):
        a["results"] = favourites(effective(a))
        a["welcomed"] = True
        a["pending_count"] = 1
        put(c, accounts, uid, a)
    elif op != "state":
        put(c, accounts, uid, a)
    history = [summary(get(c, orders, i)) for i in a["history"][:20]]
    return dict(
        basket(a, False),
        profile=a["profile"],
        rules=a.get("rules", {}),
        remember=a.get("remember", True),
        reorder_id=a.get("reorder_id"),
        reorder_ids=a.get("reorder_ids", [a["reorder_id"]])
        if a.get("reorder_id")
        else [],
        menu_name=a.get("menu_name"),
        usage=a.get("usage"),
        fallback=a.get("fallback", False),
        pending_count=a.get("pending_count", 1),
        preview=a.get("preview")
        if a.get("preview", {}).get("expires", 0) > time.time()
        else None,
        history=history,
        order=history[0] if history else None,
        results=a["results"],
        messages=a["messages"],
        trace=a.get("trace", []),
        guest=not (a["password"] or a.get("evaluation")),
        mode="Gemini" if os.getenv("GEMINI_API_KEY") else "Local demo",
    )
