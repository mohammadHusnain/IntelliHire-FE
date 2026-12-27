import { Badge, FactList } from "@/components/app/primitives";
import { Counts, DetailDrawer, FlagForReview, OpenFlags, Section } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { useRemote } from "@/hooks/useRemote";
import { statusLabel } from "@/lib/applicationMap";
import { formatDate } from "@/lib/candidateStats";
import { communityStatusLabel, communityStatusTone, joinModeShort, postKindLabel } from "@/lib/communityMap";
import { JOB_STATUS, employmentLabel, workModeLabel } from "@/lib/jobMap";
import { ago } from "@/lib/platformMap";

/** Raise a flag against what is open. The flag's source is `admin`. */
const FlagTarget = ({ type, id, ...rest }) => <FlagForReview send={(reason) => platformAdminApi.flag(type, id, reason)} {...rest} />;

const Text = ({ children }) => <p className="whitespace-pre-line text-[14px] leading-6 text-stone-600 [overflow-wrap:anywhere]">{children}</p>;

/** One company's role, read-only. */
export function JobDrawer({ row, onClose, onFlagged }) {
  const detail = useRemote((o) => platformAdminApi.job(row.id, o), [row.id]);
  return (
    <DetailDrawer remote={detail} loading="Loading the job" title={row.title} subtitle={row.company?.name} onClose={onClose}>
      {(job) => (
        <>
          <FactList
            items={[
              ["Status", <Badge key="status" tone={JOB_STATUS[job.status]?.tone}>{JOB_STATUS[job.status]?.label || job.status}</Badge>],
              ["Type", [employmentLabel(job.employment_type), workModeLabel(job.work_mode)].filter(Boolean).join(", ")],
              ["Location", job.location],
              ["Openings", job.openings],
              ["Deadline", job.deadline ? formatDate(job.deadline) : "None"],
              ["Published", job.published_at ? formatDate(job.published_at) : "Not yet"],
              ["Created by", job.created_by],
              ["Skills", job.required_skills?.join(", ")],
            ]}
          />
          <Section title="Applications"><Counts counts={job.applications_by_status} labelOf={statusLabel} empty="No applications yet." /></Section>
          {job.description && <Section title="Description"><Text>{job.description}</Text></Section>}
          <OpenFlags flags={job.open_flags} />
          <FlagTarget type="job" id={job.id} onFlagged={onFlagged} />
        </>
      )}
    </DetailDrawer>
  );
}

/** One company's community and its last posts, read-only. */
export function CommunityDrawer({ row, onClose, onFlagged }) {
  const detail = useRemote((o) => platformAdminApi.community(row.id, o), [row.id]);
  return (
    <DetailDrawer remote={detail} loading="Loading the community" title={row.name} subtitle={row.company?.name} onClose={onClose}>
      {(c) => (
        <>
          <FactList
            items={[
              ["Status", <Badge key="status" tone={communityStatusTone(c.status)}>{communityStatusLabel(c.status)}</Badge>],
              ["Joining", joinModeShort(c.join_mode)],
              ["Active members", c.members_active ?? 0],
              ["Count shown in lists", c.member_count ?? 0],
              ["Posts", c.posts_total ?? 0],
              ["Created", formatDate(c.created_at)],
            ]}
          />
          {(c.mission || c.description) && <Section title="About"><Text>{[c.mission, c.description].filter(Boolean).join("\n\n")}</Text></Section>}
          <Section title="Recent posts">
            {!c.recent_posts?.length ? (
              <p className="text-[14px] text-stone-500">Nothing posted yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {c.recent_posts.map((post) => (
                  <li key={post.id} className="space-y-1 py-3 first:pt-0">
                    <p className="text-[14px] font-medium leading-5 text-ink [overflow-wrap:anywhere]">{post.title}</p>
                    <p className="text-[13px] leading-5 text-stone-500">{postKindLabel(post.kind)}, {ago(post.created_at)}{post.status === "archived" && ", archived"}</p>
                    <FlagTarget type="community_post" id={post.id} onFlagged={onFlagged} label="Flag this post" quiet />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <OpenFlags flags={c.open_flags} />
          <FlagTarget type="community" id={c.id} onFlagged={onFlagged} />
        </>
      )}
    </DetailDrawer>
  );
}
