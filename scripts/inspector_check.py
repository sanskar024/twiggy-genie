import json, subprocess, httpx, tempfile, os

base = os.getenv("API_URL", "http://127.0.0.1:8137").rstrip("/")


def main():
    auth = httpx.post(
        base + "/api/eval/token",
        json={"city": "Bengaluru", "diet": "veg", "budget": 500},
    ).json()
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json") as config:
        json.dump(
            {
                "mcpServers": {
                    "twiggy": {
                        "type": "http",
                        "url": base + "/mcp",
                        "headers": {"Authorization": "Bearer " + auth["token"]},
                    }
                }
            },
            config,
        )
        config.flush()

        def call(name, **args):
            r = subprocess.run(
                [
                    "npx",
                    "--yes",
                    "@modelcontextprotocol/inspector@2.20.0",
                    "--cli",
                    "--config",
                    config.name,
                    "--server",
                    "twiggy",
                    "--method",
                    "tools/call",
                    "--tool-name",
                    name,
                    "--tool-args-json",
                    json.dumps(args),
                    "--format",
                    "json",
                ],
                capture_output=True,
                text=True,
                timeout=40,
            )
            if r.returncode:
                raise RuntimeError(f"Inspector failed for {name}")
            z = json.loads(r.stdout)["result"]
            assert not z.get("isError"), name
            print(name, "ok", flush=True)
            return z["structuredContent"]

        d = call("search_restaurants")["results"][0]
        call("get_menu", restaurant_id=d["restaurant_id"])
        call("add_to_cart", dish_id=d["id"])
        call("view_cart")
        q = call("preview_order", address="Demo Road")["preview"]
        o = call("place_order", approved=True, confirmation_id=q["confirmation_id"])[
            "order"
        ]
        call("track_order", order_id=o["id"])
        assert call("cancel_order", order_id=o["id"])["status"] == "CANCELLED"


if __name__ == "__main__":
    main()
