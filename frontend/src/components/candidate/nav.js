import { BriefcaseBusiness, ClipboardCheck, Code2, FileBarChart2, Globe2, LayoutDashboard, MessageSquare, Mic, Settings, UserRound } from "lucide-react";

export const CANDIDATE_NAV = [
  {
    group: "Practice",
    items: [
      { to: "/candidate/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/candidate/interview/setup", label: "Interviews", icon: Mic, match: "/candidate/interview" },
      { to: "/candidate/assessments", label: "Assessments", icon: ClipboardCheck, match: ["/candidate/assessments", "/candidate/assessment-attempts/"] },
      { to: "/candidate/coding", label: "Coding", icon: Code2, match: ["/candidate/coding"] },
      { to: "/candidate/reports", label: "Reports", icon: FileBarChart2, match: ["/candidate/reports", "/candidate/report/"], badge: "reports" },
      { to: "/candidate/applications", label: "Applications", icon: BriefcaseBusiness, match: "/candidate/applications" },
    ],
  },
  {
    group: "You",
    items: [
      { to: "/candidate/profile", label: "Profile", icon: UserRound },
      { to: "/candidate/communities", label: "Communities", icon: Globe2, badge: "communities", match: ["/candidate/communities"] },
      { to: "/candidate/community-messages", label: "Messages", icon: MessageSquare },
      { to: "/candidate/settings", label: "Settings", icon: Settings },
    ],
  },
];

export const PAGE_META = [
  { match: "/candidate/dashboard", title: "Dashboard" },
  { match: "/candidate/interview/setup", title: "New interview", parent: { label: "Interviews", to: "/candidate/interview/setup" } },
  { match: "/candidate/assessments/new", title: "New assessment", parent: { label: "Assessments", to: "/candidate/assessments" } },
  { match: "/candidate/assessments/", title: "Assessment", parent: { label: "Assessments", to: "/candidate/assessments" } },
  { match: "/candidate/assessment-attempts/", title: "Assessment report", parent: { label: "Assessments", to: "/candidate/assessments" } },
  { match: "/candidate/assessments", title: "Assessments" },
  { match: "/candidate/coding/new", title: "New coding challenge", parent: { label: "Coding", to: "/candidate/coding" } },
  { match: "/candidate/coding/", title: "Coding challenge", parent: { label: "Coding", to: "/candidate/coding" } },
  { match: "/candidate/coding-attempts/", title: "Coding report", parent: { label: "Coding", to: "/candidate/coding" } },
  { match: "/candidate/coding", title: "Coding challenges" },
  { match: "/candidate/reports", title: "Reports" },
  { match: "/candidate/report/", title: "Report", parent: { label: "Reports", to: "/candidate/reports" } },
  { match: "/candidate/applications", title: "Applications" },
  { match: "/candidate/profile", title: "Profile" },
  { match: "/candidate/community-messages", title: "Private messages", parent: { label: "Communities", to: "/candidate/communities" } },
  { match: "/candidate/communities/", title: "Community", parent: { label: "Communities", to: "/candidate/communities" } },
  { match: "/candidate/communities", title: "Communities" },
  { match: "/candidate/settings", title: "Settings" },
];
