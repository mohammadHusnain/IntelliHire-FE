// Account and company status labels and badge tones, shared by the admin screens.
export const ACCOUNT_STATUS = {
  active: { label: "Active", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  suspended: { label: "Suspended", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
};

/** What an admin can decide about a company in this state. `rejected`: what is done with a rejected one.
    Demo: reactivate it. Real backend: approve it (overturn the rejection). */
export const companyDecisions = (status, rejected = "reactivate") =>
  ({
    pending: [{ kind: "approve", label: "Approve", main: true }, { kind: "reject", label: "Reject" }],
    active: [{ kind: "suspend", label: "Suspend" }],
    suspended: [{ kind: "activate", label: "Reactivate" }],
    rejected: [rejected === "approve" ? { kind: "approve", label: "Approve" } : { kind: "activate", label: "Reactivate" }],
  })[status] ?? [];
