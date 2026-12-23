"""Exercise the history prompt, full menu and consent using a disposable diner."""

import json
import httpx
from .mcp_check import base


def run():
    with httpx.Client(
        base_url=base + "/api/", timeout=90, headers={"X-Twiggy": "1"}
    ) as c:

        def post(path, **body):
            return c.post(path, json=body).raise_for_status().json()

        def chat(text):
            response = c.post("chat", json={"text": text}).raise_for_status()
            return json.loads(response.text.strip().split("data: ")[-1])

        token = post(
            "eval/token",
            city="Bengaluru",
            diet="veg",
            allergens=[],
            address="Demo",
            budget=5000,
        )["token"]
        c.headers["Authorization"] = "Bearer " + token
        first = chat("I want to eat something sweet")
        assert not first["reorder_id"] and first["results"], (
            "Run during dessert restaurant opening hours"
        )
        selected = first["results"][-1]
        added = post("cart", dish_id=selected["id"])
        assert added["menu_name"] == selected["restaurant"]
        menu = (
            c.get("restaurants/" + selected["restaurant_id"] + "/menu?max_price=100000")
            .raise_for_status()
            .json()["results"]
        )
        assert added["results"] == menu
        quote = post("orders/preview")["preview"]
        order = post("orders", confirmation_id=quote["confirmation_id"], approved=True)[
            "order"
        ]

        def offer():
            s = chat("something sweet")
            assert s["results"][0]["id"] == selected["id"] == s["reorder_id"]
            assert {d["id"] for d in s["results"]} == {
                d["id"] for d in first["results"]
            }
            assert not s["items"] and "?" in s["messages"][-1]
            print("Available choices", len(s["results"]), "menu size", len(menu))

        offer()
        assert not chat("no thanks")["items"]
        offer()
        accepted = chat("yes")
        assert accepted["items"][0]["id"] == selected["id"]
        assert accepted["results"] == menu and accepted["preview"]
        assert accepted["order"]["id"] == order["id"]
        post("cart", dish_id=selected["id"], quantity=0)
        post("features/memory", enabled=False)
        assert not chat("something sweet")["reorder_id"]
        print("Reorder journey passed")


if __name__ == "__main__":
    run()
