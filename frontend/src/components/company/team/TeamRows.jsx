import { Avatar } from "@/components/app/HeaderMenus";
import { ActionMenu, Badge, Select } from "@/components/app/primitives";
import { formatDate } from "@/lib/candidateStats";
import { MEMBER_ROLES } from "@/lib/companyMap";

const INVITE_TONE = { pending: "warning", accepted: "success", revoked: "neutral", expired: "danger" };
const INVITE_WORD = { pending: "Pending", accepted: "Accepted", revoked: "Revoked", expired: "Expired" };

/** People and invitations share one set of columns: who, their title, their role or status, and what can be done. */
function Line({ avatar, name, note, email, title, end, menu }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,176px)_168px_44px]">
      <div className="flex min-w-0 items-center gap-3">
        {avatar}
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[14px] font-medium leading-5 text-ink"><span className="truncate">{name}</span>{note}</p>
          <p className="truncate text-[13px] leading-5 text-stone-500">{email}</p>
        </div>
      </div>
      <p className="order-last col-span-2 truncate text-[14px] leading-5 text-stone-600 empty:hidden md:order-none md:col-span-1 md:empty:block">{title}</p>
      <div className="order-last col-span-2 md:order-none md:col-span-1">{end}</div>
      <div className="flex min-h-[36px] items-center justify-end md:order-none">{menu}</div>
    </li>
  );
}

export function MemberRow({ member: m, isSelf, admin, busy, onRole, onEditTitle, onDeactivate, onReactivate }) {
  const changes = admin && !isSelf; // the server refuses a change to your own role or access
  return (
    <Line
      avatar={<Avatar name={m.name} size={36} tone={m.role === "admin" ? "dark" : "person"} />}
      name={m.name}
      note={<>{isSelf && <span className="text-[13px] font-normal text-stone-500">You</span>}{!m.active && <Badge tone="danger">Deactivated</Badge>}</>}
      email={<a href={`mailto:${m.email}`} className="hover:text-ink hover:underline">{m.email}</a>}
      title={m.jobTitle}
      end={changes
        ? <Select label={`Role of ${m.name}`} value={m.role} onChange={(role) => !busy && onRole(m, role)} options={MEMBER_ROLES} />
        : <span className="text-[14px] text-stone-600">{m.roleLabel}</span>}
      menu={admin && (
        <ActionMenu
          label={`More for ${m.name}`}
          items={[
            { label: "Edit job title", disabled: busy, onSelect: () => onEditTitle(m) },
            changes && (m.active ? { label: "Deactivate", danger: true, disabled: busy, onSelect: () => onDeactivate(m) } : { label: "Reactivate", disabled: busy, onSelect: () => onReactivate(m) }),
          ]}
        />
      )}
    />
  );
}

export function InvitationRow({ invitation: i, busy, onAction }) {
  const when = i.status === "accepted" ? `Accepted ${formatDate(i.acceptedAt)}` : i.status === "expired" ? `Expired ${formatDate(i.expiresAt)}` : i.status === "pending" ? `Expires ${formatDate(i.expiresAt)}` : `Sent ${formatDate(i.createdAt)}`;
  const pending = i.status === "pending";
  return (
    <Line
      avatar={<Avatar name={i.name} size={36} />}
      name={i.name}
      note={<Badge tone={INVITE_TONE[i.status] || "neutral"}>{INVITE_WORD[i.status] || i.status}</Badge>}
      email={i.email}
      title={[i.roleLabel, i.jobTitle].filter(Boolean).join(", ")}
      end={<span className="text-[13px] leading-5 text-stone-500">{when}</span>}
      menu={(pending || i.status === "expired") && (
        <ActionMenu
          label={`More for ${i.name}`}
          items={[
            { label: "Resend invitation", disabled: busy, onSelect: () => onAction(i, "resend") },
            pending && { label: "Revoke invitation", danger: true, disabled: busy, onSelect: () => onAction(i, "revoke") },
          ]}
        />
      )}
    />
  );
}
