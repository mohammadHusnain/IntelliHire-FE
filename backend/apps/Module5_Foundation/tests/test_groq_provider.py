import openai
import pytest

from apps.Module5_Foundation.ai.errors import AIConfigurationError, AIInvalidOutput, AIUnavailable
from apps.Module5_Foundation.ai.providers import get_provider
from apps.Module5_Foundation.ai.providers.groq_provider import BASE_URL, GroqProvider

from .test_openai_provider import CHAT, Client, completion, status_error


def chat(outcome, **overrides):
    client = Client(chat=outcome)
    return GroqProvider(client=client).chat(**{**CHAT, **overrides}), client.calls["chat"]


def test_the_output_is_capped_to_groqs_quota_and_reasoning_stays_short(settings):
    settings.GROQ_MAX_OUTPUT_TOKENS, settings.GROQ_REASONING_EFFORT = 3000, "low"
    result, sent = chat(completion('{"a": 1}'), max_tokens=8192)
    assert result.text == '{"a": 1}' and sent["max_completion_tokens"] == 3000 and sent["reasoning_effort"] == "low"
    assert chat(completion(), max_tokens=500)[1]["max_completion_tokens"] == 500
    settings.GROQ_REASONING_EFFORT = ""
    assert "reasoning_effort" not in chat(completion())[1]


def test_broken_json_can_be_asked_for_again_but_other_bad_requests_cannot():
    with pytest.raises(AIInvalidOutput):
        chat(status_error(openai.BadRequestError, 400, body={"error": {"code": "json_validate_failed"}}))
    with pytest.raises(AIConfigurationError):
        chat(status_error(openai.BadRequestError, 400, body={"error": {"code": "model_not_found"}}))
    with pytest.raises(AIUnavailable):
        chat(status_error(openai.RateLimitError, 429))


def test_it_talks_to_groq_with_its_own_key(settings):
    settings.GROQ_API_KEY, settings.OPENAI_API_KEY = "gsk-test", "sk-openai"
    client = get_provider("groq")._client(5)
    assert client.api_key == "gsk-test" and str(client.base_url).rstrip("/") == BASE_URL
    settings.GROQ_API_KEY = ""
    with pytest.raises(AIConfigurationError, match="GROQ_API_KEY"):
        get_provider("groq")._client(5)


def test_embeddings_and_speech_are_refused():
    with pytest.raises(AIConfigurationError):
        GroqProvider().embed(["x"], model="m", timeout=5)
    with pytest.raises(AIConfigurationError):
        GroqProvider().transcribe(None, model="m", timeout=5)
