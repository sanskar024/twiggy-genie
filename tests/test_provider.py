import asyncio
from unittest.mock import AsyncMock, patch
from apps.api.agent import parse


@patch.dict("os.environ", {"GEMINI_API_KEY": "test-only"})
def test_provider_fallback(caplog):
    with patch("google.genai.Client") as client:
        client.return_value.aio.models.generate_content = AsyncMock(
            side_effect=ValueError("private-text")
        )
        client.return_value.aio.aclose = AsyncMock()
        result = asyncio.run(parse({"text": "spicy veg", "previous": []}))
        assert result["fallback"] and result["plan"].diet == "veg"
        assert "private-text" not in caplog.text


def test_distinguishes_minutes_from_budget():
    from apps.api.agent import local

    plan = local("within 30 minutes, under ₹300, vegetarian, no peanuts")
    assert (plan.max_price, plan.max_eta, plan.diet, plan.avoid) == (
        300,
        30,
        "veg",
        ["peanut"],
    )
    assert local("within 20 mins").max_price is None
    assert set(local("no nuts").avoid) == {"tree_nut", "peanut"}
    assert local("non-veg, no dairy").diet != "veg"


def test_usage_cost_is_explicit(monkeypatch):
    from evals.run import estimate_cost

    monkeypatch.setenv("EVAL_MODEL", "test")
    monkeypatch.setenv("PRICE_DATE", "2026-01-01")
    monkeypatch.setenv("USD_PER_M_INPUT", "1")
    monkeypatch.setenv("USD_PER_M_OUTPUT", "2")
    assert (
        estimate_cost("Gemini", [{"model": "test", "input": 100, "output": 50}])
        == 0.0002
    )
    assert estimate_cost("Gemini", [None]) is None
    assert estimate_cost("Local demo", [None]) == 0
