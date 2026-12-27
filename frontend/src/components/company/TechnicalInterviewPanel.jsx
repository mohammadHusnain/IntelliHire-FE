// The technical interviews of one candidate: send the link, follow it, read the answers. Sending needs a screening that
// recommends to advance, unless an admin or HR manager overrides with a reason. `sessions` is shared with the screening panel.
import { useState } from "react";
import { Loader2, RefreshCw, Send } from "lucide-react";
import { ActionMenu, Badge, Card, CardHeader, Dialog, FormField, Notice } from "@/components/app/primitives";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import InterviewSession from "@/components/company/InterviewSession";
import InviteForm from "@/components/company/InviteForm";
import { interviewsApi } from "@/api/interviewsApi";
import { FINISHED_SESSIONS, OPEN_SESSIONS, sessionTone, words } from "@/lib/interviewSessions";
import { toast } from "@/store/toastStore";

const MANAGE_ROLES = ["admin", "hr_manager", "recruiter"];
const OVERRIDE_ROLES = ["admin", "hr_manager"];
const date = (value) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "not known");

export default function TechnicalInterviewPanel({ applicationId, memberRole, sessions: remote }) {
  const canManage = MANAGE_ROLES.includes(memberRole);
  const canOverride = OVERRIDE_ROLES.includes(memberRole);
  const [showInvite, setShowInvite] = useState(false);
  const [busy, setBusy] = useState(""); // "invite" or the id of the interview that is being changed
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [openId, setOpenId] = useState("");
  const [toCancel, setToCancel] = useState("");
  const [extending, setExtending] = useState(null); // null | { id, days }

  const sessions = remote.data || [];
  const loading = remote.status === "loading";
  const screening = sessions.find((session) => session.kind === "screening");
  const technical = sessions.filter((session) => session.kind === "technical");
  const openTechnical = technical.some((session) => OPEN_SESSIONS.includes(session.status));
  const screeningPassed = screening?.status === "evaluated" && screening.recommendation === "advance";
  const mayInvite = canManage && remote.data && !openTechnical && (screeningPassed || canOverride);

  const invite = async (values) => {
    setError("");
    setWarning("");
    setBusy("invite");
    try {
      const result = await interviewsApi.invite(applicationId, { kind: "technical", ...values });
      if (result.warnings?.length) setWarning(result.warnings.join(" "));
      setShowInvite(false);
      remote.reload();
    } catch (cause) {
      setError(cause.fieldErrors?.note?.[0] || cause.message);
    } finally {
      setBusy("");
    }
  };

  const change = async (id, action, title) => {
    setError("");
    setBusy(id);
    try {
      await action();
      toast({ title });
      remote.reload();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy("");
    }
  };

  const extend = async (event) => {
    event.preventDefault();
    await change(extending.id, () => interviewsApi.extend(extending.id, Number(extending.days)), "Interview deadline extended.");
    setExtending(null);
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardHeader title="Technical interview" />
        <div className="flex items-center gap-2">
          <button type="button" onClick={remote.reload} disabled={loading} aria-label="Refresh interview sessions" title="Refresh interviews" className="btn-icon"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
          {mayInvite && !showInvite && <button type="button" onClick={() => { setError(""); setShowInvite(true); }} className="btn-secondary"><Send size={16} /> Invite to technical interview</button>}
        </div>
      </div>

      {remote.data && technical.length === 0 && <p className="mt-2 text-[14px] leading-6 text-stone-600">No technical interview has been sent.</p>}
      {remote.data && !screeningPassed && canManage && !openTechnical && <p className="mt-1 text-[13px] leading-5 text-stone-500">A technical interview is normally sent after an evaluated screening recommendation to advance. Only an admin or HR manager can override that prerequisite.</p>}

      {showInvite && (
        <InviteForm
          id="technical"
          option={canOverride && !screeningPassed ? "Override screening prerequisite" : ""}
          reasonLabel="Reason for override"
          busy={busy === "invite"}
          error={error}
          onSend={invite}
          onCancel={() => setShowInvite(false)}
        />
      )}
      {remote.status === "error" && <Notice tone="danger" className="mt-3" onRetry={remote.reload}>{remote.error.message}</Notice>}
      {error && !showInvite && <Notice tone="danger" className="mt-3">{error}</Notice>}
      {warning && <Notice tone="warning" className="mt-3">{warning}</Notice>}

      {loading && !remote.data ? (
        <p role="status" className="mt-2 flex items-center gap-2 text-[14px] text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading interviews</p>
      ) : technical.length > 0 && (
        <ol className="mt-3 divide-y divide-[var(--line)]">
          {technical.map((session) => {
            const open = OPEN_SESSIONS.includes(session.status);
            const shown = openId === session.id;
            const actions = [
              canManage && open && { label: "Resend link", onSelect: () => change(session.id, () => interviewsApi.resend(session.id), "A fresh invitation link has been emailed.") },
              canManage && open && { label: "Extend deadline", onSelect: () => setExtending({ id: session.id, days: 7 }) },
              canOverride && FINISHED_SESSIONS.includes(session.status) && session.status !== "evaluating" && { label: "Re-evaluate", onSelect: () => change(session.id, () => interviewsApi.reevaluate(session.id), "Evaluation queued. The scores and insights refresh when it finishes.") },
              canManage && open && { label: "Cancel interview", danger: true, onSelect: () => setToCancel(session.id) },
            ].filter(Boolean);
            return (
              <li key={session.id} className="py-4 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-3">
                      {session.overall_score != null && <span className="text-[20px] font-semibold leading-7 tabular-nums text-ink">{session.overall_score}/100</span>}
                      <Badge tone={sessionTone(session.status)}>{words(session.status)}</Badge>
                    </p>
                    <p className="mt-1 text-[13px] leading-5 text-stone-500">Invited {date(session.invited_at)}, {session.answered_count}/{session.question_target} answered, expires {date(session.expires_at)}</p>
                    {session.status === "evaluated" && session.recommendation == null && <p className="text-[13px] leading-5 text-stone-500">No automatic hiring recommendation is made for technical interviews.</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {busy === session.id && <Loader2 size={16} aria-label="Working" className="animate-spin text-stone-500" />}
                    <button type="button" onClick={() => setOpenId(shown ? "" : session.id)} aria-expanded={shown} className="btn-secondary">{shown ? "Hide details" : "View details"}</button>
                    {actions.length > 0 && <ActionMenu label="More for this technical interview" items={actions} />}
                  </div>
                </div>
                {shown && <div className="mt-5 border-t border-[var(--line)] pt-5"><InterviewSession id={session.id} status={session.status} /></div>}
              </li>
            );
          })}
        </ol>
      )}

      {extending && (
        <Dialog title="Extend the deadline" busy={busy === extending.id} onClose={() => !busy && setExtending(null)} onSubmit={extend} actions={<button type="submit" disabled={Boolean(busy) || Number(extending.days) < 1 || Number(extending.days) > 14} className="btn-primary">{busy && <Loader2 size={16} className="animate-spin" />} Save extension</button>}>
          <div className="mt-5">
            <FormField label="Add days (1 to 14)" htmlFor="extend-days">
              <input id="extend-days" type="number" min="1" max="14" value={extending.days} onChange={(e) => setExtending({ ...extending, days: e.target.value })} className="field !w-24" autoFocus />
            </FormField>
          </div>
        </Dialog>
      )}
      <ConfirmDialog
        open={!!toCancel}
        title="Cancel this technical interview?"
        message="Its candidate link will stop working right away."
        confirmLabel="Cancel interview"
        danger
        busy={!!toCancel && busy === toCancel}
        onConfirm={async () => {
          await change(toCancel, () => interviewsApi.cancel(toCancel), "Technical interview cancelled.");
          setToCancel("");
        }}
        onClose={() => setToCancel("")}
      />
    </Card>
  );
}
