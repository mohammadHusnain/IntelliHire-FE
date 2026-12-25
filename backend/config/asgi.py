import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.production")

from django.core.asgi import get_asgi_application  # noqa: E402

django_application = get_asgi_application()  # must run before anything imports models

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402

from apps.Module7_Interviews.live.routing import websocket_urlpatterns as interview_routes  # noqa: E402
from apps.Module12_Communities.live.routing import websocket_urlpatterns as community_routes  # noqa: E402

# No AuthMiddlewareStack: both consumers check a token sent in their first frame (the interview
# token, or a community member's access token), so nothing secret travels in the URL. The interview
# call needs no channel layer (it talks to its own Gemini session); the community hub uses one to fan
# events out to everyone listening (CHANNEL_REDIS_URL for more than one process).
application = ProtocolTypeRouter({
    "http": django_application,
    "websocket": URLRouter(interview_routes + community_routes),
})
