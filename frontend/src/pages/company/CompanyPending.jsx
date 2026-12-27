import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Notice, StageStrip } from "@/components/app/primitives";
import TeamPhoto from "@/components/company/TeamPhoto";
import BrandLogo from "@/components/shared/BrandLogo";
import { useAuthStore } from "@/store/authStore";
import { useLogout } from "@/hooks/useLogout";
import { useRemote } from "@/hooks/useRemote";
import { api } from "@/api/client";
import { USE_MOCK_API } from "@/config/env";
import CompanyOnboarding from "@/pages/company/CompanyOnboarding";
import { relativeTime } from "@/lib/candidateStats";
import { toast } from "@/store/toastStore";

const STEPS = [
  { key: "received", label: "Application received", note: "We have your company details.", state: "done" },
  { key: "review", label: "Under review", note: "An administrator is checking your account.", state: "current" },
  { key: "approved", label: "Approved", note: "We email you, and you can post roles.", state: "waiting" },
];

/** Where a company waits until an administrator has approved it, and what it can do meanwhile. */
export default function CompanyPending() {
  const user = useAuthStore((s) => s.user);
  const refresh = useAuthStore((s) => s.refresh);
  const logout = useLogout();
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);

  const check = async () => {
    setChecking(true);
    const result = await refresh();
    setChecking(false);
    setCheckedAt(Date.now());
    if (result?.error) {
      toast({ type: "error", title: "Your account is no longer active", message: result.error });
      return;
    }
    if (result?.user?.status === "active") {
      toast({ title: "You're approved", message: "Taking you to your dashboard now." });
      return;
    }
    toast({ type: "info", title: "Still under review", message: "No decision yet. We will email you as soon as there is one." });
  };

  const rejected = user?.status === "rejected";
  // The company's own profile, readable while it waits (status, completion and, after a rejection, the reason).
  const company = useRemote((o) => (USE_MOCK_API ? Promise.resolve(null) : api.get("/company/profile/", o)), [checkedAt]);
  const reason = user?.statusReason || company.data?.rejection_reason || "";

  return (
    <div className="grid min-h-dvh bg-[var(--page)] font-sans text-stone-700 antialiased lg:grid-cols-[minmax(0,1fr)_minmax(0,38%)]">
      <div className="min-w-0 px-4 sm:px-6 lg:px-8">
        <header className="mx-auto flex h-16 max-w-[640px] items-center justify-between gap-4">
          <BrandLogo size="sm" />
          <button type="button" onClick={logout} className="btn-ghost">Log out</button>
        </header>

        <main className="mx-auto max-w-[640px] pb-16 pt-8 sm:pt-16">
          <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.015em] text-ink sm:text-[40px] sm:leading-[48px]">{rejected ? "Your application was not approved" : "Your account is under review"}</h1>
          <p className="mt-3 max-w-[60ch] text-[16px] leading-7 text-stone-600">
            {rejected
              ? "An administrator reviewed your company and did not approve it. Correct the details and send it for review again, or contact support if you think this is a mistake."
              : `Thanks for registering ${user?.companyName || "your company"}. An administrator checks every new employer account before it can post roles.`}
          </p>
          {reason && <Notice tone={rejected ? "danger" : "neutral"} className="mt-6" title="Reason given">{reason}</Notice>}
          {!rejected && <StageStrip label="What happens next" stages={STEPS} className="mt-8" />}

          <div className="mt-8 flex flex-col gap-2 sm:flex-row">
            {rejected && <a href="/resubmit-company" className="btn-primary">Correct and resubmit</a>}
            <button type="button" onClick={check} disabled={checking} className={rejected ? "btn-secondary" : "btn-primary"}>{checking ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : "Check status"}</button>
            <a href="mailto:support@intellihire.example" className="btn-secondary">Contact support</a>
          </div>
          <p className="mt-4 text-[13px] leading-5 text-stone-500">
            Signed in as <span className="font-medium text-ink [overflow-wrap:anywhere]">{user?.email}</span>{checkedAt && `, last checked ${relativeTime(checkedAt)}`}.
          </p>

          {!USE_MOCK_API && !rejected && (
            <section className="mt-12">
              <h2 className="text-[20px] font-semibold leading-7 text-ink">Complete your company profile</h2>
              <p className="mb-4 mt-1 text-[14px] leading-6 text-stone-600">The reviewer sees it while you wait.{company.data && ` It is ${company.data.profile_completion}% complete.`}</p>
              <CompanyOnboarding embedded />
            </section>
          )}
        </main>
      </div>
      <TeamPhoto className="sticky top-0 hidden h-dvh w-full lg:block" />
    </div>
  );
}
