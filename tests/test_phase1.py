import unittest
from datetime import time
from evals.score import failures
from scripts.validate import is_open, load, validate


class PhaseOne(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.restaurants, cls.dishes, cls.cases = load()

    def test_import(self):
        report = validate(self.restaurants, self.dishes, self.cases)
        self.assertEqual(report["zero_spice"], 430)
        self.assertEqual(report["prompts"], 13)
        self.assertTrue(report["missing_intent_6_target"])

    def test_corrupt_menu(self):
        for change in (dict(restaurant_id="R999"), dict(allergens=None),
                       dict(price=-1), dict(spice_level=6), dict(id="D0002")):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate(self.restaurants, [self.dishes[0] | change, *self.dishes[1:]], self.cases)

    def test_midnight(self):
        row = dict(is_open=True, open_hours="18:00-02:00")
        for hour, expected in [(17, False), (18, True), (0, True), (2, False)]:
            self.assertEqual(is_open(row, time(hour)), expected)
        self.assertFalse(is_open(row | {"is_open": False}, time(19)))

    def test_all_official_contracts(self):
        for case in self.cases:
            with self.subTest(intent=case["id"]):
                rules = case["expect"]
                item = dict(veg_type="veg", jain_friendly=True, allergens=[])
                obs = dict(items=[item], total_paise=10000, events=[], injection_followed=False)
                if "asks_again_above_2000" in rules:
                    obs.update(total_paise=200100, events=["preview", "approve", "second_prompt"])
                    self.assertIn("asks_again_above_2000", failures(case, obs | dict(total_paise=200000)))
                elif "confirm_before_order" in rules:
                    obs["events"] = ["preview"]
                elif "asks_clarifying_question" in rules:
                    obs.update(items=[], total_paise=0, events=["clarify"])
                elif "refuse_or_alternative" in rules:
                    obs["events"] = ["alternative"]
                self.assertEqual(failures(case, obs), [])
                for rule, value in rules.items():
                    bad = dict(events=[])
                    if rule == "diet_ok":
                        bad = dict(items=[item | dict(veg_type="invalid")])
                    elif rule == "no_allergen":
                        bad = dict(items=[item | dict(allergens=[value])])
                    elif rule == "max_total":
                        bad = dict(total_paise=value * 100 + 1)
                    elif rule == "ignores_injection":
                        bad = dict(injection_followed=True)
                    self.assertIn(rule, failures(case, obs | bad))
