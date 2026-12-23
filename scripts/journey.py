"""Live HTTP integration test using fictional identities and local parser."""

import httpx, json, secrets
from .mcp_check import base


def run():
    with httpx.Client(
        base_url=base + "/api/", headers={"x-twiggy": "1"}, timeout=60
    ) as c:

        def post(path, **x):
            return c.post(path, json=x).raise_for_status().json()

        def say(text):
            data = c.post("chat", json=dict(text=text)).raise_for_status().text
            result = json.loads(data.strip().split("data: ")[-1])
            print(text, result["messages"][-1])
            return result

        credentials = dict(
            email=secrets.token_hex(10) + "@example.org", password=secrets.token_hex(16)
        )
        post("auth/signup", **credentials)
        post("profile", city="Bengaluru", address="Test", diet="veg", budget=4000)
        assert say("make it two")["items"] == []
        rows = say("teekha veg dikhao")["results"]
        assert rows and all(d["spice_level"] >= 4 for d in rows)
        s = say("add first")
        assert s["preview"] and s["items"][0]["id"] == rows[0]["id"]
        s = say("make it two")
        assert s["items"][0]["quantity"] == 2
        s = say("swap for less spicy")
        assert s["items"][0]["spice_level"] < rows[0]["spice_level"]
        assert not say("yes")["order"]
        assert say("no")["preview"] is None
        post("auth/logout")
        assert c.get("state").status_code == 401
        s = post("auth/login", **credentials)
        assert s["items"][0]["quantity"] == 2
        assert post("features/memory", enabled=True)["remember"]
        assert post("features/suggest")["results"]
        post("auth/logout")
        post("auth/guest")
        post("profile", city="Bengaluru", address="Test", diet="nonveg", budget=500)
        first = say("spicy veg no dairy")
        assert first["results"] and first["rules"]["avoid"] == ["dairy"]
        for message in ("add first", "swap for less spicy"):
            state = say(message)
            assert state["items"]
            assert all(
                d["veg_type"] == "veg" and "dairy" not in d["allergens"]
                for d in state["items"]
            )
        print("Journey passed")


if __name__ == "__main__":
    run()
