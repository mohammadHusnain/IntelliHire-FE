import { Link } from "react-router-dom";
import { Copy, CopyPlus, Eye, Loader2, Pencil, Trash2, XCircle } from "lucide-react";
import { ActionMenu, Badge } from "@/components/app/primitives";
import { JOB_STATUS, employmentLabel, formatDeadline, workModeLabel } from "@/lib/jobMap";
import { ROUTES } from "@/config/routes";

const page = (job, name) => `${ROUTES.COMPANY.JOBS}/${job.id}/${name}`;

function deadlineText(job) {
  if (!job.deadline) return null;
  if (job.expired) return <><span className="text-amber-800">Deadline passed</span><span>, {formatDeadline(job.deadline)}</span></>;
  if (job.status !== "open") return formatDeadline(job.deadline);
  return `${job.daysLeft} ${job.daysLeft === 1 ? "day" : "days"} left, ${formatDeadline(job.deadline)}`;
}

/**
 * One role. The row opens its candidates; a draft, which has none, opens where it is written. The button is the next
 * step of that role (publish, edit, reopen); everything else is in "More".
 */
export default function RoleRow({ job, canEdit, canManage, working, onCopy, onDuplicate, onPublish, onClose, onReopen, onDelete }) {
  const draft = job.status === "draft";
  const open = job.status === "open";
  const closed = job.status === "closed";
  const status = JOB_STATUS[job.status] || { label: job.status, tone: "neutral" };
  const facts = [job.department, employmentLabel(job.employmentType), job.location, workModeLabel(job.workMode)].filter(Boolean).join(", ");
  const button = "btn-secondary !h-11 !px-3 sm:!h-9";

  return (
    <li className="relative grid min-h-[var(--row)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-stone-50 sm:px-5 md:grid-cols-[minmax(0,1fr)_224px_72px_128px]">
      <div className="min-w-0">
        <Link to={draft ? page(job, canEdit ? "edit" : "preview") : page(job, "candidates")} className="block truncate text-[14px] font-medium leading-5 text-ink after:absolute after:inset-0 after:content-['']">{job.title}</Link>
        <p className="mt-0.5 text-[13px] leading-5 text-stone-500 md:truncate">{facts}</p>
      </div>
      <div className="order-3 min-w-0 text-[13px] leading-5 text-stone-500 md:order-none">
        {!draft && <p className="tabular-nums text-ink">{job.applicationsCount} {job.applicationsCount === 1 ? "application" : "applications"}</p>}
        <p className="tabular-nums">{deadlineText(job)}</p>
      </div>
      <div className="order-2 justify-self-end md:order-none md:justify-self-start"><Badge tone={status.tone}>{status.label}</Badge></div>
      <div className="relative z-10 order-4 -mr-2 flex items-center justify-end gap-1 justify-self-end md:order-none">
        {canEdit && draft && <button type="button" disabled={working} onClick={() => onPublish(job)} className={button}>{working && <Loader2 size={14} className="animate-spin" />} Publish</button>}
        {canEdit && open && <Link to={page(job, "edit")} aria-label={`Edit ${job.title}`} className={button}>Edit</Link>}
        {canManage && closed && <button type="button" disabled={working} onClick={() => onReopen(job)} className={button}>Reopen</button>}
        <ActionMenu
          label={`More for ${job.title}`}
          items={[
            { label: "Preview", icon: Eye, to: page(job, "preview") },
            canEdit && draft && { label: "Edit", icon: Pencil, to: page(job, "edit") },
            open && job.shareUrl && { label: "Copy link", icon: Copy, onSelect: () => onCopy(job) },
            canEdit && { label: "Duplicate", icon: CopyPlus, disabled: working, onSelect: () => onDuplicate(job) },
            canEdit && open && { label: "Close role", icon: XCircle, disabled: working, onSelect: () => onClose(job) },
            canManage && draft && { label: "Delete draft", icon: Trash2, danger: true, disabled: working, onSelect: () => onDelete(job) },
          ]}
        />
      </div>
      {job.expired && canEdit && <p className="order-5 col-span-full text-[13px] leading-5 text-amber-800">It no longer takes applications. Close it, then reopen it with a new deadline to keep going.</p>}
    </li>
  );
}
