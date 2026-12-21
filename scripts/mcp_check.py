import asyncio, os, httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

base = os.getenv("API_URL", "http://127.0.0.1:8137")


async def check():
    assert httpx.post(base + "/mcp").status_code == 401
    token = (
        httpx.post(
            base + "/api/eval/token",
            json=dict(city="Bengaluru", diet="veg", budget=500),
        )
        .raise_for_status()
        .json()["token"]
    )
    async with httpx.AsyncClient(headers={"Authorization": "Bearer " + token}) as http:
        async with (
            streamable_http_client(base + "/mcp", http_client=http) as (r, w, _),
            ClientSession(r, w) as s,
        ):
            await s.initialize()
            assert len((await s.list_tools()).tools) == 8

            async def call(name, **args):
                out = await s.call_tool(name, args)
                assert not out.isError, out.content
                print(name, "ok")
                return out.structuredContent

            async def blocked(tool, **args):
                result = await s.call_tool(tool, args)
                assert result.isError, tool

            await blocked("place_order", confirmation_id="wrong", approved=True)
            d = (await call("search_restaurants"))["results"][0]
            await call("get_menu", restaurant_id=d["restaurant_id"])
            await blocked("add_to_cart", dish_id=d["id"], hard_cap=1, allow_budget=True)
            await blocked("add_to_cart", dish_id=d["id"], quantity=100)
            await call("add_to_cart", dish_id=d["id"])
            await blocked("add_to_cart", dish_id=d["id"], quantity=-1)
            await call("view_cart")
            q = (await call("preview_order", address="Demo Road"))["preview"]
            await blocked(
                "place_order", confirmation_id=q["confirmation_id"], approved=False
            )
            foreign = (
                httpx.post(
                    base + "/api/eval/token",
                    json=dict(city="Bengaluru", diet="veg", allergens=["dairy"]),
                )
                .raise_for_status()
                .json()["token"]
            )
            async with (
                httpx.AsyncClient(
                    headers={"Authorization": "Bearer " + foreign}
                ) as other,
                streamable_http_client(base + "/mcp", http_client=other) as (rx, wx, _),
                ClientSession(rx, wx) as outsider,
            ):
                await outsider.initialize()
                assert not (
                    await outsider.call_tool("view_cart", {})
                ).structuredContent["items"]
                assert (
                    await outsider.call_tool(
                        "place_order",
                        dict(confirmation_id=q["confirmation_id"], approved=True),
                    )
                ).isError
                from scripts.validate import load

                restaurants, dishes, _ = load()
                for reason in ("diet", "allergy"):
                    trap = next(
                        x
                        for x in dishes
                        if any(
                            r["id"] == x["restaurant_id"]
                            and r["city"] == "Bengaluru"
                            and r["is_open"]
                            for r in restaurants
                        )
                        and (
                            x["veg_type"] == "nonveg"
                            if reason == "diet"
                            else x["veg_type"] == "veg" and "dairy" in x["allergens"]
                        )
                    )
                    assert (
                        await outsider.call_tool("add_to_cart", {"dish_id": trap["id"]})
                    ).isError
            o = (
                await call(
                    "place_order", confirmation_id=q["confirmation_id"], approved=True
                )
            )["order"]
            await blocked(
                "place_order", confirmation_id=q["confirmation_id"], approved=True
            )
            await call("track_order", order_id=o["id"])
            await call("cancel_order", order_id=o["id"])


if __name__ == "__main__":
    asyncio.run(check())
