import { Link } from "react-router-dom";
import { Avatar } from "@/components/app/HeaderMenus";
import { Drawer, FactList, Notice } from "@/components/app/primitives";
import { StatusBadge } from "@/components/admin/companyParts";
import { Counts, InlineError, Loading, OpenFlags, Section } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { USE_MOCK_API } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { useRemote } from "@/hooks/useRemote";
import { practiceSummaryFor } from "@/lib/adminStats";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { memberRoleLabel } from "@/lib/companyMap";
import { ago, eventTypeLabel } from "@/lib/platformMap";

/** What only the platform-admin endpoint (Module 13) knows: counts, the company membership, recent activity and open flags. */
function ServerUserDetail({ userId }) {
  const detail = useRemote((o) => platformAdminApi.userDetail(userId, o), [userId]);
  const d = detail.data;

  if (detail.status === "loading" && !d) return <Loading label="Loading the rest" />;
  if (detail.status === "error") return detail.error.status === 404 ? null : <InlineError message={detail.error.message} onRetry={detail.reload} />;
  if (!d) return null;

  return (
    <>
      <Section title="On the platform">
        <FactList
          items={[
            ["Last sign-in", d.last_login ? ago(d.last_login) : "Never"],
            ["Email checked", d.email_verified ? "Yes" : "No"],
            ["Member of", d.company && `${d.company.name}, ${memberRoleLabel(d.company.role)}${d.company.is_active ? "" : " (deactivated)"}`],
          ]}
        />
        {Object.keys(d.counts || {}).length > 0 && <div className="mt-3 border-t border-[var(--line)] pt-3"><Counts counts={d.counts} /></div>}
      </Section>
      <OpenFlags flags={d.open_flags} />
      <Section title="Recent activity">
        {!d.recent_activity?.length ? (
          <p className="text-[14px] text-stone-500">Nothing recorded for this account yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)] text-[14px] leading-5">
            {d.recent_activity.map((event) => (
              <li key={event.id} className="py-2.5 first:pt-0">
                <p className="flex items-baseline justify-between gap-4 font-medium text-ink">{eventTypeLabel(event.event_type)} <span className="shrink-0 text-[13px] font-normal text-stone-500">{ago(event.created_at)}</span></p>
                <p className="text-[13px] text-stone-500 [overflow-wrap:anywhere]">{event.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

/** Everything about one account, with what can be done to it (`actions`) under it. */
export default function UserDrawer({ account: a, actions, onClose }) {
  const company = a.role === "company";
  const practice = company ? null : practiceSummaryFor(a.id); // demo data only
  const profile = practice?.profile || {};
  const skills = profile.skills || a.skills || [];
  return (
    <Drawer title={a.name} subtitle={a.email} accent={<Avatar name={a.name} size={44} />} onClose={onClose} footer={actions}>
      <div className="space-y-6">
        <p className="flex flex-wrap items-center gap-2 text-[14px] text-stone-600">
          <StatusBadge status={a.status} />
          {a.statusChangedAt && <span className="text-[13px] text-stone-500">Changed {relativeTime(a.statusChangedAt)}</span>}
        </p>
        {a.statusReason && <Notice title="Reason on file">{a.statusReason}</Notice>}
        {USE_MOCK_API && !company && !practice && <Notice>No practice data yet. This candidate has not signed in on this device.</Notice>}
        <Section title={company ? "Company account" : "Candidate"}>
          <FactList
            items={[
              ["Email", <a key="email" href={`mailto:${a.email}`} className="quiet-link">{a.email}</a>],
              ...(company
                ? [["Company", a.companyName], ["Industry", a.industry], ["Team size", a.companySize], ["Website", a.website]]
                : [
                    ["Role wanted", practice?.targetRole || a.desiredRole],
                    ["Skills", skills.join(", ")],
                    ["LinkedIn", profile.links?.linkedin || a.linkedIn],
                    ["CV", profile.cv?.name || a.cvFileName],
                    ["Practice interviews", practice?.sessions],
                    ["Average score", practice?.avg || null],
                    ["Communities", practice?.memberships],
                    ["Last practice", practice?.lastAt && relativeTime(practice.lastAt)],
                  ]),
              ["Registered", formatDate(a.createdAt, { day: "numeric", month: "long", year: "numeric" })],
            ]}
          />
          {company && <Link to={ROUTES.ADMIN.COMPANIES} className="quiet-link mt-4 inline-block">Manage in Companies</Link>}
        </Section>
        {!USE_MOCK_API && <ServerUserDetail userId={a.id} />}
      </div>
    </Drawer>
  );
}
