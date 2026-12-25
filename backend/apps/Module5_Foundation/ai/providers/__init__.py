from ..errors import AIConfigurationError
from .fake import FakeProvider
from .gemini_provider import GeminiProvider
from .groq_provider import GroqProvider
from .openai_provider import OpenAIProvider

_INSTANCES = {}


def get_provider(name):
    """The provider object for `name` ("fake", "openai", "gemini" or "groq"). One instance per name."""
    if name not in _INSTANCES:
        if name == "fake":
            _INSTANCES[name] = FakeProvider()
        elif name == "openai":
            _INSTANCES[name] = OpenAIProvider()
        elif name == "gemini":
            _INSTANCES[name] = GeminiProvider()
        elif name == "groq":
            _INSTANCES[name] = GroqProvider()
        else:
            raise AIConfigurationError(f"Unknown AI provider: {name!r}.")
    return _INSTANCES[name]
