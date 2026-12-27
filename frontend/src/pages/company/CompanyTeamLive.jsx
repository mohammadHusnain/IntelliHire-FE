import { useState } from "react";
import { ActionDialog, Notice, PageHeader, PageState, Select } from "@/components/app/primitives";
import CompanyBlocked from "@/components/company/CompanyBlocked";
import InviteDrawer from "@/components/company/team/InviteDrawer";
import JobTitleDialog from "@/components/company/team/JobTitleDialog";
import { InvitationRow, MemberRow } from "@/components/company/team/TeamRows";
import { companyApi, isBlocked } from "@/api/companyApi";
import { useRemote } from "@/hooks/useRemote";
import { isCompanyAdmin } from "@/lib/companyMap";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

const FILTERS = [["", "All invitations"], ["pending", "Pending"], ["accepted", "Accepted"], ["expired", "Expired"], ["revoked", "Revoked"]].map(([value, label]) => ({ value, label }));

/** Real-backend team page: members, role changes, (de)activation and staff invitations. */
export default function CompanyTeamLive() {
  const account = useAuthStore((s) => s.user);
  const admin = isCompanyAdmin(account);
  const [filter, setFilter] = useState("");
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(() => new Set());
  const [leaving, setLeaving] = useState(null); // the member about to be deactivated
  const [titled, setTitled] = useState(null); // the member whose job title is being edited

  const members = useRemote((o) => companyApi.members(o), []);
  // Invitations are admin-only on the server: asking as anyone else would be refused, so do not ask.
  const invitations = useRemote((o) => (admin ? companyApi.invitations({ status: filter, ...o }) : Promise.resolve([])), [admin, filter]);

  if (isBlocked(members.error) || isBlocked(invitations.error)) return <CompanyBlocked onRetry={() => { members.reload(); invitations.reload(); }} />;

  const list = members.data || [];
  const invites = invitations.data || [];
  const active = list.filter((m) => m.active).length;

  const run = async (id, action, { done, onFail } = {}) => {
    setBusy((s) => new Set(s).add(id));
    try {
      const result = await action();
      if (done) toast(done(result));
      return result;
    } catch (error) {
      toast({ type: "error", title: "Couldn't do that", message: error.message });
      onFail?.(error);
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  const changeRole = (m, role) =>
    run(`m${m.id}`, () => companyApi.updateMember(m.id, { role }), { done: (r) => ({ title: "Role updated", message: `${r.name} is now ${r.roleLabel}.` }) }).then(() => members.reload());

  const setActive = async (m, isActive) => {
    await run(`m${m.id}`, () => companyApi.updateMember(m.id, { is_active: isActive }), {
      done: (r) => (isActive ? { title: `${r.name} reactivated`, message: "They have access to the workspace again." } : { type: "info", title: `${r.name} deactivated`, message: "They can no longer use this workspace." }),
    });
    setLeaving(null);
    members.reload();
  };

  const saveTitle = async (title) => {
    let refusal = "";
    const result = await run(`m${titled.id}`, () => companyApi.updateMember(titled.id, { job_title: title }), {
      done: (r) => ({ title: "Job title updated", message: r.jobTitle ? `${r.name} is now ${r.jobTitle}.` : `${r.name} has no job title.` }),
      onFail: (error) => { refusal = error.fieldErrors?.job_title?.[0] || error.message; },
    });
    if (result) {
      setTitled(null);
      members.reload();
    }
    return refusal;
  };

  const inviteAction = (invitation, kind) =>
    run(
      `i${invitation.id}`,
      () => (kind === "resend" ? companyApi.resendInvitation(invitation.id) : companyApi.revokeInvitation(invitation.id)),
      { done: () => (kind === "resend" ? { title: "Invitation sent again", message: `A new link went to ${invitation.email}.` } : { type: "info", title: "Invitation revoked", message: `${invitation.email} can no longer use the link.` }) },
    ).then(() => invitations.reload());

  const group = "flex min-h-[56px] flex-wrap items-center justify-between gap-3 bg-stone-50 px-4 py-2 sm:px-5";
  const heading = "text-[14px] font-semibold text-ink";
  const people = `${active} active ${active === 1 ? "person" : "people"}`;
  const left = list.length - active;

  return (
    <div>
      <PageHeader
        title="Team"
        subtitle="Everyone with access to this workspace."
        actions={admin && <button type="button" onClick={() => setInviting(true)} className="btn-primary">Invite a teammate</button>}
      />
      {!admin && <Notice className="mb-4">Only a company admin can invite people or change roles.</Notice>}
      {members.status === "error" && !members.data ? <Notice tone="danger" onRetry={members.reload}>{members.error.message}</Notice> : !members.data ? <PageState title="Loading team" /> : (
        <div className="surface overflow-hidden">
          <section aria-label="People">
            <div className={group}><h2 className={heading}>People</h2><p className="text-[13px] tabular-nums text-stone-500">{people}{left > 0 && `, ${left} deactivated`}</p></div>
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {list.map((m) => (
                <MemberRow key={m.id} member={m} isSelf={m.email === account?.email} admin={admin} busy={busy.has(`m${m.id}`)} onRole={changeRole} onEditTitle={setTitled} onDeactivate={setLeaving} onReactivate={(x) => setActive(x, true)} />
              ))}
            </ul>
          </section>
          {admin && (
            <section aria-label="Invitations" className="border-t border-[var(--line)]">
              <div className={group}><h2 className={heading}>Invitations</h2><Select label="Filter invitations" value={filter} onChange={setFilter} options={FILTERS} className="w-44" /></div>
              {invitations.status === "error" ? <div className="border-t border-[var(--line)] p-4"><Notice tone="danger" onRetry={invitations.reload}>{invitations.error.message}</Notice></div> : (
                <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  {invites.map((i) => <InvitationRow key={i.id} invitation={i} busy={busy.has(`i${i.id}`)} onAction={inviteAction} />)}
                  {invites.length === 0 && <li className="px-4 py-5 text-[14px] text-stone-600 sm:px-5">{!invitations.data ? "Loading invitations…" : filter ? "No invitation has this status." : "No invitations yet."}</li>}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {inviting && <InviteDrawer onClose={() => setInviting(false)} onSent={() => { setInviting(false); invitations.reload(); members.reload(); }} />}
      {titled && <JobTitleDialog member={titled} busy={busy.has(`m${titled.id}`)} onSave={saveTitle} onClose={() => setTitled(null)} />}
      {leaving && (
        <ActionDialog
          title={`Deactivate ${leaving.name}?`}
          message="They are signed out and lose access to this workspace straight away. You can reactivate them later."
          confirmLabel="Deactivate"
          tone="danger"
          busy={busy.has(`m${leaving.id}`)}
          onConfirm={() => setActive(leaving, false)}
          onClose={() => setLeaving(null)}
        />
      )}
    </div>
  );
}
