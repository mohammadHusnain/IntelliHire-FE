"""The community emails. Only members who turned on "Community email updates" get them; the callers check that."""
from apps.common.email_design import button, card, compose, quote, site_url, text, tiles
from apps.common.mail import send_email_on_commit


def _card(community, chip="", **content):
    return card(community.name, f"Community by {community.company.name}", colour=community.company.primary_color, chip=chip, **content)


def _send(user, community, *, subject, kind, picture, heading, preview, blocks):
    send_email_on_commit(
        to=user.email,
        subject=subject,
        kind=kind,
        **compose(
            picture=picture,
            heading=heading,
            name=user.full_name,
            preview=preview,
            blocks=blocks,
            company=community.company,
            reason='You received this email because "Community email updates" is on in your IntelliHire settings.',
        ),
    )


def send_community_removed(user, community):
    _send(
        user, community, kind="community_removed", picture="community-closed", subject=f"{community.name} is no longer available",
        heading="A community has closed", preview=f"{community.name} is no longer available.",
        blocks=[
            text(f"The community {community.name} by {community.company.name} has been closed and is no longer available. You do not need to do anything."),
            _card(community, "Closed"),
        ],
    )  # fmt: skip


def send_member_removed(user, community, reason):
    _send(
        user, community, kind="community_member_removed", picture="community-left", subject=f"You were removed from {community.name}",
        heading="Your membership has ended", preview=f"You are no longer a member of {community.name}.",
        blocks=[text(f"You are no longer a member of {community.name} by {community.company.name}."), _card(community), quote("Reason", reason)],
    )  # fmt: skip


def send_join_approved(user, community, link):
    _send(
        user, community, kind="community_join_approved", picture="community-welcome", subject=f"Welcome to {community.name}",
        heading=f"Welcome to {community.name}", preview="Your request to join was approved.",
        blocks=[
            text(f"Your request to join {community.name} by {community.company.name} was approved. You can now read the posts and take part."),
            _card(community, "Member"),
            button("Open the community", site_url(link)),
        ],
    )  # fmt: skip


def send_invitation(user, community, message, days, link):
    company = community.company.name
    _send(
        user, community, kind="community_invitation", picture="community-invitation", subject=f"You are invited to join {community.name}",
        heading=f"Join {community.name}", preview=f"{company} invited you to its community.",
        blocks=[
            text(f"{company} invited you to join the community {community.name}."),
            card(company, "Wrote to you", colour=community.company.primary_color, body=message) if message else None,
            tiles(("Community", community.name), ("Invitation valid for", f"{days} days")),
            button("See the invitation", site_url(link)),
        ],
    )  # fmt: skip


def send_new_post(user, community, post, link):
    _send(
        user, community, kind="community_post", picture="community-post", subject=f"New in {community.name}: {post.title}",
        heading=f"New in {community.name}", preview=post.title or f"{community.company.name} posted an update.",
        blocks=[
            text(f"{community.company.name} posted in {community.name}:"),
            _card(community, headline=post.title, body=post.body[:500]),
            button("Read the post", site_url(link)),
        ],
    )  # fmt: skip
