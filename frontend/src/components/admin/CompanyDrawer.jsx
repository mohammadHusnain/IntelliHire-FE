import { Mail } from "lucide-react";
import { Badge, Drawer, FactList, Notice, ProgressBar } from "@/components/app/primitives";
import { CompanyLogo, StatusBadge } from "@/components/admin/companyParts";
import { Counts, InlineError, Loading, OpenFlags, Section } from "@/components/admin/platformParts";
import { platformAdminApi } from "@/api/platformAdminApi";
import { platformCompaniesApi } from "@/api/platformCompaniesApi";
import { useRemote } from "@/hooks/useRemote";
import { formatDate, relativeTime } from "@/lib/candidateStats";
import { memberRoleLabel } from "@/lib/companyMap";

/** Module 13's onboarding view: how far this company has got, its staff and its open flags. */
function Onboarding({ companyId }) {
  const remote = useRemote((o) => platformAdminApi.companyOnboarding(companyId, o), [companyId]);
  const d = remote.data;

  if (remote.status === "loading" && !d) return <Loading label="Loading their progress" />;
  if (remote.status === "error") return remote.error.status === 404 ? null : <InlineError message={remote.error.message} onRetry={remote.reload} />;
  if (!d) return null;

  const complete = Math.round(d.profile_completion ?? 0);
  return (
    <>
      <Section title="Activity">
        <div className="mb-4">
          <p className="mb-2 flex justify-between text-[14px] text-stone-500">Profile completed <span className="font-medium tabular-nums text-ink">{complete}%</span></p>
          <ProgressBar value={complete} />
        </div>
        <FactList
          items={[
            ["Roles", <Counts key="roles" counts={d.jobs_by_status} empty="None yet" />],
            ["Members", <Counts key="members" counts={d.members_by_role} labelOf={memberRoleLabel} empty="None yet" />],
            ["Applications", d.applications_total ?? 0],
            ["Communities", d.communities ?? 0],
          ]}
        />
      </Section>
      <Section title="Staff accounts">
        {!d.staff?.length ? (
          <p className="text-[14px] text-stone-500">No staff accounts yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)] text-[14px] leading-5">
            {d.staff.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{member.full_name}</span>
                  <span className="block truncate text-[13px] text-stone-500">{member.email}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-stone-600">{!member.is_active && <Badge tone="warning">Deactivated</Badge>} {memberRoleLabel(member.role)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <OpenFlags flags={d.open_flags} />
    </>
  );
}

/** Everything about one company, with the decision (`actions`) under it. */
export default function CompanyDrawer({ company, actions, onClose }) {
  const detail = useRemote((o) => platformCompaniesApi.detail(company.id, o), [company.id]);
  const c = detail.data || company;
  return (
    <Drawer title={company.companyName} subtitle={company.industry || "Company account"} accent={<CompanyLogo company={company} size={44} />} onClose={onClose} footer={actions}>
      <div className="space-y-6">
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-stone-500">
            <StatusBadge status={c.status} />
            {c.statusChangedAt && <span>Reviewed {relativeTime(c.statusChangedAt)}{c.reviewedBy ? ` by ${c.reviewedBy}` : ""}</span>}
          </p>
          {detail.status === "error" && <InlineError message={detail.error.message} onRetry={detail.reload} />}
          {c.statusReason && <Notice title="Reason on file">{c.statusReason}</Notice>}
        </div>
        <Section title="Company">
          <FactList
            items={[
              ["Industry", c.industry],
              ["Team size", c.companySize],
              ["Headquarters", c.location],
              ["Website", c.website && <a href={c.website} target="_blank" rel="noreferrer noopener" className="quiet-link">{c.website.replace(/^https?:\/\/|\/$/g, "")}</a>],
              ["Official email", c.email],
              ["Phone", c.phone],
              ["Registered", formatDate(c.createdAt, { day: "numeric", month: "long", year: "numeric" })],
            ]}
          />
          {c.description && <p className="mt-3 border-t border-[var(--line)] pt-3 text-[14px] leading-6 text-stone-600">{c.description}</p>}
        </Section>
        <Section title="Administrator">
          <FactList
            items={[
              ["Name", c.name],
              ["Email", <a key="email" href={`mailto:${c.adminEmail || c.email}`} className="quiet-link"><Mail size={14} aria-hidden className="mr-1.5 inline" />{c.adminEmail || c.email}</a>],
              ["Email check", c.adminEmail && (c.adminEmailVerified ? "Verified" : "Not verified yet")],
            ]}
          />
        </Section>
        <Onboarding companyId={c.id} />
      </div>
    </Drawer>
  );
}
