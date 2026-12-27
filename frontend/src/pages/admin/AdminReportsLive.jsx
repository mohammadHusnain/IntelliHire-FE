// Platform reports (Module 13 §13.2): the analytics (interview outcomes, averages, practice demand, growth) and the AI usage report.
import { useState } from "react";
import { PageHeader, Tabs } from "@/components/app/primitives";
import AiUsage from "@/components/admin/AiUsage";
import AnalyticsPanel from "@/components/admin/AnalyticsPanel";

export default function AdminReportsLive() {
  const [tab, setTab] = useState("analytics");
  return (
    <div>
      <PageHeader title="Reports" subtitle="How the platform is used, and what the AI models were asked to do." />
      <Tabs value={tab} onChange={setTab} options={[{ value: "analytics", label: "Analytics" }, { value: "ai", label: "AI usage" }]} />
      <div className="mt-6">{tab === "analytics" ? <AnalyticsPanel /> : <AiUsage />}</div>
    </div>
  );
}
