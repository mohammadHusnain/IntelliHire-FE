from django.urls import path

from .consumer import CommunityLiveConsumer

# The access token travels in the first frame, not the path, so it never reaches an access log.
websocket_urlpatterns = [path("ws/communities/live/", CommunityLiveConsumer.as_asgi())]
