"""Groq adapter: an OpenAI-compatible API, so only the address, the key and a few chat options differ. Chat only."""
import openai

from django.conf import settings

from ..errors import AIConfigurationError, AIInvalidOutput
from .openai_provider import OpenAIProvider, _error_code

BASE_URL = "https://api.groq.com/openai/v1"


class GroqProvider(OpenAIProvider):
    name = "groq"

    def _client(self, timeout):
        if self._injected is not None:
            return self._injected
        if not settings.GROQ_API_KEY:
            raise AIConfigurationError("GROQ_API_KEY is not set.")
        return openai.OpenAI(api_key=settings.GROQ_API_KEY, base_url=BASE_URL, timeout=timeout, max_retries=0)

    def _chat_options(self, max_tokens):
        # Groq counts the requested output against the tokens-per-minute quota, so a large ceiling is refused outright.
        options = {"max_completion_tokens": min(max_tokens, settings.GROQ_MAX_OUTPUT_TOKENS)}
        if settings.GROQ_REASONING_EFFORT:
            options["reasoning_effort"] = settings.GROQ_REASONING_EFFORT
        return options

    @staticmethod
    def _call(func, **kwargs):
        def checked(**arguments):
            try:
                return func(**arguments)
            except openai.BadRequestError as exc:
                if _error_code(exc) == "json_validate_failed":  # the model wrote broken JSON: asking again can help
                    raise AIInvalidOutput("The reply was not valid JSON.") from exc
                raise

        return OpenAIProvider._call(checked, **kwargs)

    def embed(self, texts, *, model, timeout):
        raise AIConfigurationError("Groq is only used for text answers, not embeddings.")

    def transcribe(self, file, *, model, timeout):
        raise AIConfigurationError("Groq is only used for text answers, not transcription.")
