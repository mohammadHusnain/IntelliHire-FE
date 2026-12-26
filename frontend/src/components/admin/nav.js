import { Building2, Flag, Globe2, LayoutDashboard, ScrollText, Settings, TrendingUp, Users } from "lucide-react";
import { ROUTES } from "@/config/routes";

export const ADMIN_NAV = [
  {
    group: "Overview",
    items: [{ to: ROUTES.ADMIN.DASHBOARD, label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    group: "Manage",
    items: [
      { to: ROUTES.ADMIN.COMPANIES, label: "Companies", icon: Building2, badge: "companies" },
      { to: ROUTES.ADMIN.USERS, label: "Users", icon: Users },
      { to: ROUTES.ADMIN.COMMUNITIES, label: "Jobs and communities", icon: Globe2 },
      { to: ROUTES.ADMIN.MODERATION, label: "Moderation", icon: Flag },
    ],
  },
  {
    group: "Insight",
    items: [
      { to: ROUTES.ADMIN.REPORTS, label: "Reports", icon: TrendingUp },
      { to: ROUTES.ADMIN.MANAGEMENT, label: "Activity log", icon: ScrollText },
    ],
  },
  {
    group: "Platform",
    items: [{ to: ROUTES.ADMIN.SETTINGS, label: "Settings", icon: Settings }],
  },
];

export const ADMIN_PAGE_META = [
  { match: ROUTES.ADMIN.DASHBOARD, title: "Dashboard" },
  { match: ROUTES.ADMIN.COMPANIES, title: "Companies" },
  { match: ROUTES.ADMIN.USERS, title: "Users" },
  { match: ROUTES.ADMIN.COMMUNITIES, title: "Jobs and communities" },
  { match: ROUTES.ADMIN.MODERATION, title: "Moderation" },
  { match: ROUTES.ADMIN.REPORTS, title: "Reports" },
  { match: ROUTES.ADMIN.MANAGEMENT, title: "Activity log" },
  { match: ROUTES.ADMIN.SETTINGS, title: "Settings" },
];
