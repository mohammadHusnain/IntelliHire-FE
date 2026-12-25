"""Pushing events to connected browsers (the WebSocket in `live/consumer.py`). Writing always goes through the REST API; this only
tells the other side that something happened. A dead channel layer must never fail the request that triggered it."""
import json
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction

logger = logging.getLogger(__name__)


def community_group(community_id):
    return f"community.{community_id}"


def user_group(user_id):
    return f"user.{user_id}"


def publish(group, event, data):
    """Send `{"event": event, "data": data}` to everyone listening on `group`, after the surrounding transaction commits."""
    text = json.dumps({"event": event, "data": data}, cls=DjangoJSONEncoder)

    def send():
        try:
            layer = get_channel_layer()
            if layer is not None:
                async_to_sync(layer.group_send)(group, {"type": "hub.event", "text": text})
        except Exception:
            logger.warning("Could not publish a community event to %s", group, exc_info=True)

    transaction.on_commit(send)
