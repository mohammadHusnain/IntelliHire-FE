# Module 12 — Talent communities

Django app label `communities` · Phase 2 guide, Module 12 · API under `/api/company/communities/…` and `/api/candidate/communities…`.

| Area | Where |
|---|---|
| Models: community, membership, invitation, join request, post, response | `models.py`, `migrations/` |
| Who fits a community | `services/eligibility.py` |
| Communities, membership, requests, invitations | `services/core.py` |
| Posts, responses, batched notification | `services/posts.py`, `tasks.py` |
| Discovery and staff candidate search | `services/discovery.py` |
| API | `views.py` (staff), `candidate_views.py`, `serializers.py`, `company_urls.py`, `candidate_urls.py` |
| Repair command | `management/commands/recompute_member_counts.py` |
| Community 2.0 hub: feed, comments, reactions, chat, directory, restrictions, reports | `hub_views.py`, `hub_serializers.py`, `hub_urls.py`, `services/{actors,content,chat,directory,flags,mentions,shape,live}.py` |
| Direct messages and blocking | `dm_views.py`, `services/direct.py` |
| WebSocket (live events) | `live/consumer.py`, `live/routing.py`, wired in `config/asgi.py` |
| Tests | `tests/` (`test_hub.py`, `test_hub_direct_live.py`) |

Rules worth knowing
- **One eligibility function** drives discovery, requests and invitation previews.
- **The cached count is recomputed, never incremented,** in the same transaction as every change.
- **Staff never see contact details** of candidates in search, requests or members; only candidates who opted in can be found.
- **Notifications survive a restart:** the post row holds the cursor and the sweep resumes it.

- **Writing goes through REST; the WebSocket only says something happened.** Events are published after commit and a dead channel layer never fails a request. Set `CHANNEL_REDIS_URL` for more than one process.
- **Members and the team share `/api/communities/<id>/hub/`;** `actor_for` decides who is acting and everyone else gets 404.
- **Reports are Module 13 flags;** removing content settles its open reports.

Contracts: `documentation/API_CONTRACTS.md` (Module 12 and Community 2.0 hub). Decisions: D-145-D-150, D-178-D-190.

Run only this module's tests: `python -m pytest apps/Module12_Communities`
