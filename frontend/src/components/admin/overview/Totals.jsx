import { Link } from "react-router-dom";
import { Card, CardHeader, StatStrip, StatTile } from "@/components/app/primitives";
import { Counts } from "@/components/admin/platformParts";
import { ROUTES } from "@/config/routes";

const sum = (counts) => Object.values(counts || {}).reduce((a, b) => a + b, 0);

/** The four numbers of the platform. */
export function MainNumbers({ metrics: m, accounts, companies }) {
  return (
    <StatStrip>
      <StatTile label="Users" value={m ? m.users?.total ?? 0 : accounts} />
      <StatTile label="Companies" value={companies.all} hint={`${companies.active} active`} />
      <StatTile label="Open roles" value={m ? m.jobs?.open ?? 0 : "—"} />
      <StatTile label="Interviews, 30 days" value={m ? sum(m.interviews_30_days) : "—"} />
    </StatStrip>
  );
}

function Figures({ title, link, items }) {
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader title={title} action={link} />
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
        {items.map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="text-[13px] leading-5 text-stone-500">{name}</dt>
            <dd className="text-[20px] font-semibold leading-7 tabular-nums text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** What came in and what the AI did, then the same platform counted by role, status and kind. */
export function Totals({ metrics: m }) {
  const { applications = {}, ai_24h: ai = {} } = m;
  const rows = [
    ["Users by role", <Counts key="role" counts={m.users?.by_role} />],
    ["Users by status", <Counts key="status" counts={m.users?.by_status} />],
    ["Companies", <Counts key="companies" counts={m.companies?.by_status} />],
    ["Roles", <Counts key="roles" counts={m.jobs?.by_status} />],
    ["Interviews, 30 days", <Counts key="interviews" counts={m.interviews_30_days} />],
    ["Communities", <Counts key="communities" counts={{ total: m.communities?.total ?? 0 }} labelOf={() => "Live"} />],
  ];
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <Figures title="Applications" items={[["Last 7 days", applications.last_7_days ?? 0], ["Last 30 days", applications.last_30_days ?? 0], ["All time", applications.total ?? 0]]} />
        <Figures
          title="AI, last 24 hours"
          link={<Link to={ROUTES.ADMIN.REPORTS} className="quiet-link shrink-0">AI usage report</Link>}
          items={[["Calls", ai.calls ?? 0], ["Failed", ai.failures ?? 0], ["Average time", `${ai.average_latency_ms ?? 0} ms`], ["Tokens", ((ai.prompt_tokens ?? 0) + (ai.completion_tokens ?? 0)).toLocaleString("en-US")]]}
        />
      </div>
      <Card className="p-5 sm:p-6">
        <CardHeader title="The platform in detail" />
        <dl className="mt-3 divide-y divide-[var(--line)]">
          {rows.map(([name, value]) => (
            <div key={name} className="grid gap-x-6 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)]">
              <dt className="text-[14px] leading-6 text-stone-500">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <Link to={ROUTES.ADMIN.USERS} className="quiet-link">All users</Link>
          <Link to={ROUTES.ADMIN.COMMUNITIES} className="quiet-link">Jobs and communities</Link>
          <Link to={ROUTES.ADMIN.MANAGEMENT} className="quiet-link">Activity log</Link>
        </p>
      </Card>
    </>
  );
}
