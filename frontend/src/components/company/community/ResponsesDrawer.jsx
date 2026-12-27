import { Link } from "react-router-dom";
import { Drawer } from "@/components/app/primitives";
import { InlineError, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { useRemote } from "@/hooks/useRemote";
import { relativeTime } from "@/lib/candidateStats";
import { ROUTES } from "@/config/routes";
import { PeopleList, PersonRow } from "./parts";

/** The members who said they are interested in one post. */
export default function ResponsesDrawer({ community, post, onClose }) {
  const responses = useRemote((o) => communitiesApi.postResponses(community.id, post.id, { pageSize: 50 }, o), [community.id, post.id]);
  const rows = responses.data?.results || [];
  return (
    <Drawer title="Interested members" subtitle={post.title} onClose={onClose}>
      {responses.status === "error" && <InlineError message={responses.error.message} onRetry={responses.reload} />}
      {!responses.data ? responses.status === "loading" && <Loading label="Loading responses" /> : rows.length === 0 ? <p className="text-[14px] text-stone-600">Nobody has shown interest yet.</p> : (
        <PeopleList>
          {rows.map((row, index) => (
            <PersonRow key={`${row.candidate.id}-${index}`} person={row.candidate} meta={relativeTime(row.createdAt)}>
              {row.message && <p className="border-l-2 border-stone-300 pl-3 text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{row.message}</p>}
            </PersonRow>
          ))}
        </PeopleList>
      )}
      <p className="mt-5 border-t border-[var(--line)] pt-5 text-[13px] leading-5 text-stone-500">
        <Link to={ROUTES.COMPANY.CANDIDATES} className="text-brand hover:underline">Your applicants</Link> are separate: showing interest here is not an application.
      </p>
    </Drawer>
  );
}
