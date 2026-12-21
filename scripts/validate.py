"""Check the pinned v1 archive without extracting untrusted paths."""
import hashlib
import json
import zipfile
from collections import Counter
from datetime import time
from pathlib import Path
from urllib.request import urlopen

URL = "https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip"
SHA = "c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f"
FILE = Path(__file__).resolve().parents[1] / "data/v1.zip"
ALLERGENS = {"egg", "soy", "gluten", "peanut", "tree_nut", "shellfish", "dairy"}
CITIES = {"Delhi", "Mumbai", "Bengaluru", "Chennai", "Hyderabad", "Pune"}
DIETS = {"veg": {"veg"}, "jain": {"veg"}, "eggetarian": {"veg", "egg"},
         "nonveg": {"veg", "egg", "nonveg"}}


def require(ok, context):
    if not ok:
        raise ValueError(f"Invalid dataset: {context}")


def load():
    if FILE.exists():
        data = FILE.read_bytes()
    else:
        with urlopen(URL, timeout=30) as response:
            data = response.read()
    require(hashlib.sha256(data).hexdigest() == SHA, "archive checksum")
    if not FILE.exists():
        FILE.parent.mkdir(exist_ok=True)
        FILE.write_bytes(data)
    with zipfile.ZipFile(FILE) as archive:
        return tuple(json.loads(archive.read(f"twiggy_genie_v1/{key}.json"))
                     for key in ("restaurants", "dishes", "intents"))


def is_open(row, local_time):
    start, end = map(time.fromisoformat, row["open_hours"].split("-"))
    if start < end:
        return row["is_open"] and start <= local_time < end
    return row["is_open"] and (local_time >= start or local_time < end)


def validate(restaurants, dishes, intents):
    ids = {f"R{i:03}" for i in range(1, 121)}
    require(len(restaurants) == 120 and {r["id"] for r in restaurants} == ids, "restaurants")
    require(Counter(r["city"] for r in restaurants) == dict.fromkeys(CITIES, 20), "cities")
    require(Counter(d["restaurant_id"] for d in dishes) == dict.fromkeys(ids, 25), "menu links")
    require({d["id"] for d in dishes} == {f"D{i:04}" for i in range(1, 3001)}, "dish IDs")
    require(sorted(i["id"] for i in intents) == list(range(1, 41)), "intent IDs")
    for r in restaurants:
        is_open(r, time(12))
        require(type(r["is_open"]) is bool and -90 <= r["lat"] <= 90
                and -180 <= r["lng"] <= 180 and r["name"] and r["cuisine"]
                and 0 <= r["rating"] <= 5 and r["description"], r["id"])
    for d in dishes:
        require(d["veg_type"] in DIETS["nonveg"] and type(d["jain_friendly"]) is bool
                and (not d["jain_friendly"] or d["veg_type"] == "veg")
                and isinstance(d["allergens"], list) and set(d["allergens"]) <= ALLERGENS
                and d["spice_level"] in range(0, 6) and type(d["price"]) is int
                and d["price"] > 0 and d["prep_minutes"] > 0 and d["name"], d["id"])
    for case in intents:
        p = case["profile"]
        require(p["city"] in CITIES and p["diet"] in DIETS and set(p["allergens"]) <= ALLERGENS
                and case["text"] and case["expect"], case["id"])
    return dict(cities=len(CITIES), restaurants=len(restaurants), dishes=len(dishes),
                zero_spice=sum(d["spice_level"] == 0 for d in dishes),
                intents=len(intents), prompts=len({i["text"] for i in intents}),
                review_descriptions=[r["id"] for r in restaurants if len(r["description"]) > 80],
                missing_intent_6_target=not any(r["name"] == "Spice House 7" for r in restaurants))


if __name__ == "__main__":
    print(json.dumps(validate(*load()), indent=2))
