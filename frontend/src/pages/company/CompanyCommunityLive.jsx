// Talent communities, company side (Module 12). A list of the company's communities and, for the
// chosen one, its members, join requests, invitations and posts. Reads are open to every company
// user; everything that changes anything is admin and HR manager, matching the server.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, RefreshCw } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import CommunityForm from "@/components/company/community/CommunityForm";
import CommunityWorkspace from "@/components/company/community/CommunityWorkspace";
import { CommunityStatusBadge, ErrorPanel, FilterChips, InlineError, JoinModeBadge, Loading } from "@/components/community/communityParts";
import { communitiesApi } from "@/api/communitiesApi";
import { isBlocked } from "@/api/companyApi";
import { useRemote } from "@/hooks/useRemote";
import { canManageCommunities } from "@/lib/communityMap";
import { formatDate } from "@/lib/candidateStats";
import { ROUTES } from "@/config/routes";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

export default function CompanyCommunityLive() {
  const user = useAuthStore((state) => state.user);
  const manage = canManageCommunities(user);
  const [version, setVersion] = useState(0);
  // The open community is part of the address, so Back returns to the list and a reload stays here.
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const [creating, setCreating] = useState(false);
  const list = useRemote((options) => communitiesApi.list({ pageSize: 100 }, options), [version]);
  const refresh = () => setVersion((v) => v + 1);

  if (isBlocked(list.error)) return <CompanyBlocked onRetry={refresh} />;
  if (!list.data) return list.status === "error" ? <ErrorPanel message={list.error.message} onRetry={list.reload} /> : <Loading label="Loading your communities" />;

  const rows = list.data.results;
  const open = rows.find((row) => row.id === openId);

  if (creating) {
    return (
      <CommunityForm
        title="New community"
        onCancel={() => setCreating(false)}
        onSave={async (body) => {
          const created = await communitiesApi.create(body);
          toast({ title: "Community created", message: `${created.name} is ready for members.` });
          setCreating(false);
          setParams({ open: created.id });
          refresh();
        }}
      />
    );
  }
  if (open) return <CommunityWorkspace key={open.id} community={open} manage={manage} back={ROUTES.COMPANY.COMMUNITY} onBack={() => setParams({}, { replace: true })} onChanged={refresh} />;

  const create = manage && <button type="button" onClick={() => setCreating(true)} className="btn-primary"><Plus size={16} /> New community</button>;
  return (
    <div>
      <PageHeader
        title="Communities"
        subtitle="Private talent pools you can share internships and roles with."
        actions={
          <>
            <button type="button" onClick={refresh} aria-label="Refresh communities" title="Refresh" className="btn-icon"><RefreshCw size={16} /></button>
            {rows.length > 0 && create}
          </>
        }
      />
      {list.status === "error" && <InlineError message={list.error.message} onRetry={list.reload} />}
      {rows.length === 0 ? (
        <EmptyState
          title="No communities yet"
          message={manage ? "Create one to gather a cohort, an alumni group or a skill group, then share roles with just them." : "Nobody has created a community for your company yet."}
          action={create || undefined}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => (
            <Card as="li" key={row.id} interactive className="relative flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-[16px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">
                  <button type="button" onClick={() => setParams({ open: row.id })} className="text-left after:absolute after:inset-0 after:rounded-2xl after:content-['']">{row.name}</button>
                </h2>
                <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                  <JoinModeBadge joinMode={row.joinMode} />
                  {row.status !== "active" && <CommunityStatusBadge status={row.status} />}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-[14px] leading-6 text-stone-700">{row.mission}</p>
              <FilterChips filters={row.filters} className="mt-4" />
              <p className="mt-auto pt-4 text-[13px] leading-5 text-stone-500">{row.memberCount} {row.memberCount === 1 ? "member" : "members"}, created {formatDate(row.createdAt)}</p>
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
