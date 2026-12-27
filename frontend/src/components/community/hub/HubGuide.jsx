import { Card } from "@/components/app/primitives";
import { useHub } from "./HubContext";

/** Beside the feed: who reads what, and what the team can do. */
export default function HubGuide() {
  const { me, isTeam } = useHub();
  const { company } = me.community;
  const lines = isTeam
    ? [
        `Everything you post shows your name and “${company} team”.`,
        `You can pin up to ${me.limits?.pins ?? 3} posts to the top of the feed.`,
        "When you remove something, its author is told your reason.",
        "To stop one person from writing, open their profile in Members. They can still read.",
      ]
    : [
        `Posts and the chat can be read by every member and by the ${company} team.`,
        `Jobs, internships, events and announcements are posted by the ${company} team only.`,
        "If something is wrong, choose Report in its menu. The author is not told who reported it.",
      ];
  return (
    <Card className="p-5">
      <h2 className="text-[16px] font-semibold leading-6 text-ink">{isTeam ? "Running this community" : "How it works here"}</h2>
      <ul className="mt-3 space-y-3 text-[14px] leading-6 text-stone-600">
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </Card>
  );
}
