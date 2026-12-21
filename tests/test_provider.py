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
