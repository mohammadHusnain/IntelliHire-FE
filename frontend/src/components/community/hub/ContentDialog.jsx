// What can be done about a post, a comment or a chat message: delete my own, remove someone's (the team), report someone's.
import { ActionDialog } from "@/components/app/primitives";
import { communityHubApi } from "@/api/communityHubApi";
import { hubErrorText } from "@/lib/communityHub";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { ReasonDrawer } from "./parts";

const KINDS = {
  post: { writer: "author", lost: "It will disappear for everyone, along with the conversation under it.", drop: communityHubApi.deletePost, remove: communityHubApi.removePost },
  comment: { writer: "author", lost: "It will disappear for everyone.", drop: communityHubApi.deleteComment, remove: communityHubApi.removeComment },
  message: { writer: "sender", lost: "It will disappear for everyone.", drop: communityHubApi.deleteChat, remove: communityHubApi.removeChat },
};

/** `ask`: "delete", "remove" or "report". `onGone(ask)` runs once the server has taken it away. */
export default function ContentDialog({ ask, type, id, author, onGone, onClose }) {
  const { communityId } = useHub();
  const kind = KINDS[type];

  if (ask === "delete") {
    return (
      <ActionDialog
        title={`Delete your ${type}?`}
        message={kind.lost}
        confirmLabel="Delete"
        tone="danger"
        onClose={onClose}
        onConfirm={async () => {
          try {
            await kind.drop(communityId, id);
            onGone(ask);
          } catch (problem) {
            toast({ title: hubErrorText(problem), type: "error" });
          }
          onClose();
        }}
      />
    );
  }
  if (ask === "remove") {
    return (
      <ReasonDrawer
        danger
        title={`Remove this ${type}`}
        subtitle={author}
        intro={`The ${kind.writer} is told why. The ${type} is hidden for everyone, and any reports about it are settled.`}
        placeholder="Why is it being removed?"
        confirmLabel={`Remove ${type}`}
        onClose={onClose}
        onSubmit={async ({ reason }) => {
          await kind.remove(communityId, id, reason);
          toast({ title: `${type[0].toUpperCase()}${type.slice(1)} removed` });
          onGone(ask);
          onClose();
        }}
      />
    );
  }
  return (
    <ReasonDrawer
      title={`Report this ${type}`}
      subtitle={author}
      intro={`The community team and the platform admins will look at it. The ${kind.writer} is not told who reported it.`}
      label="What is wrong?"
      confirmLabel="Send report"
      onClose={onClose}
      onSubmit={async ({ reason }) => {
        await communityHubApi.report(communityId, { targetType: type, targetId: id, reason });
        toast({ title: "Reported", message: "Thank you. The team will take a look." });
        onClose();
      }}
    />
  );
}
