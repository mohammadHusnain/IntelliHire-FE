// ─── Role Constants ─────────────────────────────────────────────────────────
export const ROLES = {
  CANDIDATE: "candidate",
  COMPANY: "company",
  ADMIN: "admin",
};

// ─── Route Path Constants ───────────────────────────────────────────────────
export const ROUTES = {
  // Public
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  VERIFY_EMAIL: "/verify-email",
  RESET_PASSWORD: "/reset-password",
  ACCEPT_INVITE: "/accept-invite",
  RESUBMIT_COMPANY: "/resubmit-company",
  APPLY: "/apply/:slug",
  TRACK: "/track/:token",
  TRACKING_LINK_REQUEST: "/track/request-link",
  UNAUTHORIZED: "/unauthorized",

  // Candidate
  CANDIDATE: {
    DASHBOARD: "/candidate/dashboard",
    PROFILE: "/candidate/profile",
    REPORTS: "/candidate/reports",
    INTERVIEW_SETUP: "/candidate/interview/setup",
    INTERVIEW_ROOM: "/candidate/interview/room",
    REPORT: "/candidate/report/:id",
    APPLICATIONS: "/candidate/applications",
    APPLICATION: "/candidate/applications/:id",
    ASSESSMENTS: "/candidate/assessments",
    ASSESSMENT_NEW: "/candidate/assessments/new",
    ASSESSMENT: "/candidate/assessments/:id",
    ASSESSMENT_TAKE: "/candidate/assessment-attempts/:id/take",
    ASSESSMENT_REPORT: "/candidate/assessment-attempts/:id/report",
    CODING: "/candidate/coding",
    CODING_NEW: "/candidate/coding/new",
    CODING_CHALLENGE: "/candidate/coding/:id",
    CODING_SOLVE: "/candidate/coding-attempts/:id/solve",
    CODING_REPORT: "/candidate/coding-attempts/:id/report",
  },

  // Company
  COMPANY: {
    PENDING: "/company/pending",
    ONBOARDING: "/company/onboarding",
    DASHBOARD: "/company/dashboard",
    TEAM: "/company/team",
    JOBS: "/company/jobs",
    JOB_CREATE: "/company/jobs/create",
    JOB_EDIT: "/company/jobs/:id/edit",
    JOB_PREVIEW: "/company/jobs/:id/preview",
    CANDIDATES: "/company/candidates",
    JOB_CANDIDATES: "/company/jobs/:id/candidates",
    JOB_CV_ANALYSIS: "/company/jobs/:id/cv-analysis",
    JOB_INTERVIEWS: "/company/jobs/:id/interviews",
    INTERVIEWS: "/company/interviews",
    EVALUATION: "/company/evaluation",
    CANDIDATE_PROFILE: "/company/candidates/:id",
    ANALYTICS: "/company/analytics",
    COMMUNITY: "/company/community",
    COMMUNITY_HUB: "/company/community/:communityId/hub",
    BILLING: "/company/billing",
    SETTINGS: "/company/settings",
  },

  // Admin
  ADMIN: {
    DASHBOARD: "/admin/dashboard",
    USERS: "/admin/users",
    COMPANIES: "/admin/companies",
    COMMUNITIES: "/admin/communities",
    MODERATION: "/admin/moderation",
    REPORTS: "/admin/reports",
    SETTINGS: "/admin/settings",
    MANAGEMENT: "/admin/management",
  },
};

// ─── Role → Default Dashboard Mapping ───────────────────────────────────────
export const ROLE_DASHBOARDS = {
  [ROLES.CANDIDATE]: ROUTES.CANDIDATE.DASHBOARD,
  [ROLES.COMPANY]: ROUTES.COMPANY.DASHBOARD,
  [ROLES.ADMIN]: ROUTES.ADMIN.DASHBOARD,
};
