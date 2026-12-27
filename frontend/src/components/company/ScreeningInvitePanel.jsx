// Invite one candidate to the AI screening interview (Module 7). The server only allows it for a
// shortlisted application unless an admin or HR manager overrides with a note; the UI mirrors that.
// `sessions` (every interview of this application) is loaded by the page and shared with the technical panel.
import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Card, CardHeader, Notice } from "@/components/app/primitives";
import InterviewSession from "@/components/company/InterviewSession";
import InviteForm from "@/components/company/InviteForm";
import { interviewsApi } from "@/api/interviewsApi";
import { FINISHED_SESSIONS, OPEN_SESSIONS, words } from "@/lib/interviewSessions";
import { toast } from "@/store/toastStore";

const INVITE_ROLES = ["admin", "hr_manager", "recruiter"];
const OVERRIDE_ROLES = ["admin", "hr_manager"];
const ELIGIBLE = ["shortlisted", "interview"];

export default function ScreeningInvitePanel({ applicationId, applicationStatus, memberRole, sessions }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showDetail, setShowDetail] = useState(false);
  const screening = (sessions.data || []).find((s) => s.kind === "screening");
  const canInvite = INVITE_ROLES.includes(memberRole);
  const canOverride = OVERRIDE_ROLES.includes(memberRole);
  const eligible = ELIGIBLE.includes(applicationStatus);
  const blocked = screening && OPEN_SESSIONS.includes(screening.status);
  const mayInvite = canInvite && !blocked && (eligible || canOverride);

  const send = async (values) => {
    setBusy(true);
    setError("");
    try {
      const result = await interviewsApi.invite(applicationId, { kind: "screening", ...values });
      toast({ title: "Screening invitation sent", message: result.warnings?.length ? result.warnings.join(" ") : "The candidate was emailed a private link." });
      setOpen(false);
      sessions.reload();
    } catch (cause) {
      setError(cause.fieldErrors?.note?.[0] || cause.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardHeader title="Screening interview" />
        {mayInvite && !open && <button type="button" onClick={() => { setError(""); setOpen(true); }} className="btn-secondary"><Send size={16} /> Invite to screening</button>}
      </div>

      <div className="mt-2 text-[14px] leading-6 text-stone-600">
        {sessions.status === "loading" && !sessions.data ? (
          <p role="status" className="flex items-center gap-2 text-stone-500"><Loader2 size={16} aria-hidden className="animate-spin" /> Loading</p>
        ) : screening ? (
          <p>Status: <span className="font-medium text-ink">{words(screening.status)}</span>{screening.recommendation && `, ${words(screening.recommendation).toLowerCase()}`}</p>
        ) : sessions.data && <p>Not invited yet.</p>}
        {blocked && <p>An invitation is already open, so another cannot be sent.</p>}
        {canInvite && !eligible && !blocked && !canOverride && <p>Shortlist this candidate first. Only an admin or HR manager can invite someone who is not shortlisted.</p>}
      </div>
      {sessions.status === "error" && <Notice tone="danger" className="mt-3" onRetry={sessions.reload}>{sessions.error.message}</Notice>}

      {open && (
        <InviteForm
          id="screening"
          warning={eligible ? "" : "Not shortlisted: this is an override and needs a reason."}
          option={canOverride ? "Record a note with this invitation" : ""}
          busy={busy}
          error={error}
          onSend={send}
          onCancel={() => setOpen(false)}
        />
      )}

      {screening && FINISHED_SESSIONS.includes(screening.status) && (
        <button type="button" onClick={() => setShowDetail((v) => !v)} aria-expanded={showDetail} className="quiet-link mt-3">{showDetail ? "Hide" : "View"} transcript and insights</button>
      )}
      {showDetail && screening && <div className="mt-5 border-t border-[var(--line)] pt-5"><InterviewSession id={screening.id} status={screening.status} /></div>}
    </Card>
  );
}
