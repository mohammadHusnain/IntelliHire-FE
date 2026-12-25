import { BarChart3, Briefcase, ClipboardCheck, CreditCard, Globe2, LayoutDashboard, Mic, Settings, Users, UsersRound } from "lucide-react";
import { ROUTES } from "@/config/routes";

export const COMPANY_NAV = [
  {
    group: "Hiring",
    items: [
      { to: ROUTES.COMPANY.DASHBOARD, label: "Dashboard", icon: LayoutDashboard },
      { to: ROUTES.COMPANY.JOBS, label: "Roles", icon: Briefcase, match: ["/company/jobs"] },
      { to: ROUTES.COMPANY.CANDIDATES, label: "Candidates", icon: Users, match: ["/company/candidates"], badge: "review" },
      { to: ROUTES.COMPANY.INTERVIEWS, label: "Interviews", icon: Mic },
      { to: ROUTES.COMPANY.EVALUATION, label: "Evaluation", icon: ClipboardCheck },
    ],
  },
  {
    group: "Company",
    items: [
      { to: ROUTES.COMPANY.ANALYTICS, label: "Analytics", icon: BarChart3 },
      { to: ROUTES.COMPANY.COMMUNITY, label: "Communities", icon: Globe2 },
      { to: ROUTES.COMPANY.TEAM, label: "Team", icon: UsersRound },
      { to: ROUTES.COMPANY.BILLING, label: "Billing", icon: CreditCard },
      { to: ROUTES.COMPANY.SETTINGS, label: "Settings", icon: Settings },
    ],
  },
];

export const COMPANY_PAGE_META = [
  { match: ROUTES.COMPANY.DASHBOARD, title: "Dashboard" },
  { match: "/company/jobs/create", title: "New role", parent: { label: "Roles", to: ROUTES.COMPANY.JOBS } },
  { match: (pathname) => /^\/company\/jobs\/[^/]+\/cv-analysis(?:\/|$)/.test(pathname), title: "CV analysis", parent: { label: "Applicants", to: ROUTES.COMPANY.CANDIDATES } },
  { match: ROUTES.COMPANY.EVALUATION, title: "Evaluation" },
  { match: ROUTES.COMPANY.INTERVIEWS, title: "Interviews" },
  { match: "/company/jobs/", title: "Role", parent: { label: "Roles", to: ROUTES.COMPANY.JOBS } },
  { match: ROUTES.COMPANY.JOBS, title: "Roles" },
  { match: "/company/candidates/", title: "Candidate", parent: { label: "Candidates", to: ROUTES.COMPANY.CANDIDATES } },
  { match: ROUTES.COMPANY.CANDIDATES, title: "Candidates" },
  { match: ROUTES.COMPANY.ANALYTICS, title: "Analytics" },
  { match: ROUTES.COMPANY.COMMUNITY, title: "Communities" },
  { match: ROUTES.COMPANY.TEAM, title: "Team" },
  { match: ROUTES.COMPANY.BILLING, title: "Billing" },
  { match: ROUTES.COMPANY.SETTINGS, title: "Settings" },
  { match: ROUTES.COMPANY.ONBOARDING, title: "Set up" },
];
