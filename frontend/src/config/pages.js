// Every screen of the app, each in a file of its own that is fetched when needed or shortly before.
// App.jsx builds the routes from these lists; the preloader uses the same lists to know what comes next.
import { matchPath } from "react-router-dom";
import { ROLES } from "@/config/routes";
import { page } from "@/lib/page";

// Many screens have a demo version and a real-backend version. The literal check lets the build drop the other one.
const DEMO = import.meta.env.VITE_USE_MOCK_API === "true";

// ─── Public ─────────────────────────────────────────────────────────────────
const LandingPage = page(() => import("@/pages/public/LandingPage"), () => import("@/lib/motionFeatures"));
const LoginPage = page(() => import("@/pages/public/LoginPage"), () => import("@/components/auth/AuthStory"));
const RegisterPage = page(() => import("@/pages/public/RegisterPage"), () => import("@/components/auth/AuthFigure"));
const VerifyEmailPage = page(() => import("@/pages/public/VerifyEmailPage"), () => import("@/components/auth/AuthFigure"));
const TrackingPage = page(() => import("@/pages/public/TrackingPage"));

export const NotFoundPage = page(() => import("@/pages/public/NotFoundPage"));

export const PUBLIC = [
  ["/", LandingPage],
  ["/verify-email", VerifyEmailPage],
  ["/reset-password", page(() => import("@/pages/public/ResetPasswordPage"))],
  ["/accept-invite", page(() => import("@/pages/public/AcceptInvitePage"))],
  ["/apply/:slug", page(() => import("@/pages/public/ApplyPage"))],
  ["/track/request-link", TrackingPage],
  ["/track/:token", TrackingPage],
  ["/interview/:token", page(() => import("@/pages/candidate/InterviewRoom"))],
  // Open to a signed-in rejected company too: it asks for the password itself.
  ["/resubmit-company", page(() => import("@/pages/public/ResubmitCompanyPage"))],
  ["/unauthorized", page(() => import("@/pages/public/UnauthorizedPage"))],
];

/** Only for people who are not signed in. */
export const GUEST = [
  ["/login", LoginPage],
  ["/register", RegisterPage],
];

// ─── Candidate ──────────────────────────────────────────────────────────────
export const CandidateGate = page(() => import("@/components/candidate/CandidateGate"));
export const CandidateLayout = page(() => import("@/components/candidate/CandidateLayout"));
const CandidateApplications = page(() => import("@/pages/candidate/CandidateApplications"));

/** Without the sidebar: the candidate is in the middle of something. */
export const CANDIDATE_FOCUS = [
  ["/candidate/interview/room", page(() => (DEMO ? import("@/pages/candidate/InterviewRoom") : import("@/pages/candidate/MockInterviewLive").then((m) => ({ default: m.Room }))))],
  ["/candidate/assessment-attempts/:id/take", page(() => import("@/pages/candidate/AssessmentTakePage"))],
  ["/candidate/coding-attempts/:id/solve", page(() => import("@/pages/candidate/CodingSolvePage"), () => import("@/components/candidate/coding/CodeEditor"))],
];

export const CANDIDATE = [
  ["/candidate/dashboard", page(() => (DEMO ? import("@/pages/candidate/CandidateDashboard") : import("@/pages/candidate/CandidateDashboardLive")))],
  ["/candidate/profile", page(() => import("@/pages/candidate/CandidateProfile"))],
  ["/candidate/reports", page(() => (DEMO ? import("@/pages/candidate/CandidateReports") : import("@/pages/candidate/MockInterviewLive").then((m) => ({ default: m.History }))))],
  ["/candidate/interview/setup", page(() => (DEMO ? import("@/pages/candidate/InterviewSetup") : import("@/pages/candidate/MockInterviewLive").then((m) => ({ default: m.Setup }))))],
  ["/candidate/report/:id", page(() => (DEMO ? import("@/pages/candidate/InterviewReport") : import("@/pages/candidate/MockInterviewLive").then((m) => ({ default: m.Report }))))],
  ["/candidate/assessments", page(() => import("@/pages/candidate/AssessmentsPage"))],
  ["/candidate/assessments/new", page(() => import("@/pages/candidate/AssessmentCreatePage"))],
  ["/candidate/assessments/:id", page(() => import("@/pages/candidate/AssessmentDetailPage"))],
  ["/candidate/assessment-attempts/:id/report", page(() => import("@/pages/candidate/AssessmentReportPage"))],
  ["/candidate/coding", page(() => import("@/pages/candidate/CodingPage"))],
  ["/candidate/coding/new", page(() => import("@/pages/candidate/CodingCreatePage"))],
  ["/candidate/coding/:id", page(() => import("@/pages/candidate/CodingDetailPage"))],
  ["/candidate/coding-attempts/:id/report", page(() => import("@/pages/candidate/CodingReportPage"))],
  ["/candidate/applications", CandidateApplications],
  ["/candidate/applications/:id", CandidateApplications],
  ["/candidate/communities", page(() => (DEMO ? import("@/pages/candidate/CandidateCommunities") : import("@/pages/candidate/CandidateCommunitiesLive")))],
  ["/candidate/communities/:communityId", page(() => import("@/pages/community/CommunityHubPage"))],
  ["/candidate/community-messages", page(() => import("@/pages/candidate/CommunityMessagesPage"))],
  ["/candidate/settings", page(() => import("@/pages/candidate/CandidateSettings"))],
];

// ─── Company ────────────────────────────────────────────────────────────────
export const CompanyGate = page(() => import("@/components/company/CompanyLayout").then((m) => ({ default: m.CompanyGate })));
export const CompanyLayout = page(() => import("@/components/company/CompanyLayout"));
const CompanyJobForm = page(() => (DEMO ? import("@/pages/company/CompanyJobCreate") : import("@/pages/company/CompanyJobFormLive")));
const CompanyInterviews = page(() => import("@/pages/company/CompanyInterviews"));

/** Before approval: no sidebar yet. */
export const COMPANY_FOCUS = [["/company/pending", page(() => import("@/pages/company/CompanyPending"))]];

export const COMPANY = [
  ["/company/dashboard", page(() => (DEMO ? import("@/pages/company/CompanyDashboard") : import("@/pages/company/CompanyDashboardLive")))],
  ["/company/onboarding", page(() => import("@/pages/company/CompanyOnboarding"))],
  ["/company/team", page(() => (DEMO ? import("@/pages/company/CompanyTeam") : import("@/pages/company/CompanyTeamLive")))],
  ["/company/jobs", page(() => (DEMO ? import("@/pages/company/CompanyJobs") : import("@/pages/company/CompanyJobsLive")))],
  ["/company/jobs/create", CompanyJobForm],
  ["/company/jobs/:id/edit", CompanyJobForm],
  ["/company/jobs/:id/preview", page(() => (DEMO ? import("@/pages/company/CompanyJobPreview") : import("@/pages/company/CompanyJobPreviewLive")))],
  ["/company/candidates", page(() => (DEMO ? import("@/pages/company/CompanyAllCandidates") : import("@/pages/company/CompanyApplicantsLive")))],
  ["/company/jobs/:id/candidates", page(() => (DEMO ? import("@/pages/company/CompanyCandidates") : import("@/pages/company/CompanyApplicantsLive")))],
  ["/company/jobs/:id/cv-analysis", page(() => import("@/pages/company/CompanyCVAnalysis"))],
  ["/company/jobs/:id/interviews", CompanyInterviews],
  ["/company/interviews", CompanyInterviews],
  ["/company/evaluation", page(() => import("@/pages/company/CompanyEvaluation"))],
  ["/company/candidates/:id", page(() => (DEMO ? import("@/pages/company/CompanyCandidateProfile") : import("@/pages/company/CompanyApplicantLive")))],
  ["/company/analytics", page(() => (DEMO ? import("@/pages/company/CompanyAnalytics") : import("@/pages/company/CompanyAnalyticsLive")))],
  ["/company/community", page(() => (DEMO ? import("@/pages/company/CompanyCommunity") : import("@/pages/company/CompanyCommunityLive")))],
  ["/company/community/:communityId/hub", page(() => import("@/pages/community/CommunityHubPage"))],
  ["/company/billing", page(() => import("@/pages/company/CompanyBillingLive"))],
  ["/company/settings", page(() => import("@/pages/company/CompanySettings"))],
];

// ─── Admin ──────────────────────────────────────────────────────────────────
export const AdminLayout = page(() => import("@/components/admin/AdminLayout"));

export const ADMIN = [
  ["/admin/dashboard", page(() => (DEMO ? import("@/pages/admin/AdminDashboard") : import("@/pages/admin/AdminDashboardLive")))],
  ["/admin/users", page(() => import("@/pages/admin/AdminUsers"))],
  ["/admin/companies", page(() => (DEMO ? import("@/pages/admin/AdminCompanies") : import("@/pages/admin/AdminCompaniesLive")))],
  ["/admin/communities", page(() => (DEMO ? import("@/pages/admin/AdminCommunities") : import("@/pages/admin/AdminCommunitiesLive")))],
  ["/admin/moderation", page(() => import("@/pages/admin/AdminModeration"))],
  ["/admin/reports", page(() => (DEMO ? import("@/pages/admin/AdminReports") : import("@/pages/admin/AdminReportsLive")))],
  ["/admin/settings", page(() => (DEMO ? import("@/pages/admin/AdminSettings") : import("@/pages/admin/AdminSettingsLive")))],
  ["/admin/management", page(() => (DEMO ? import("@/pages/admin/AdminManagement") : import("@/pages/admin/AdminManagementLive")))],
];

// ─── What to fetch ahead of time ────────────────────────────────────────────
const GROUPS = [
  { frame: [], screens: [...PUBLIC, ...GUEST] },
  { frame: [CandidateGate], screens: CANDIDATE_FOCUS },
  { frame: [CandidateGate, CandidateLayout], screens: CANDIDATE },
  { frame: [CompanyGate], screens: COMPANY_FOCUS },
  { frame: [CompanyGate, CompanyLayout], screens: COMPANY },
  { frame: [AdminLayout], screens: ADMIN },
];

/** Fetches the code of the screen at `pathname`, with the frame around it. Unknown addresses are ignored. */
export function preloadPath(pathname) {
  for (const { frame, screens } of GROUPS) {
    const hit = screens.find(([path]) => matchPath(path, pathname));
    if (hit) return Promise.all([...frame, hit[1]].map((Page) => Page.preload()));
  }
  return Promise.resolve();
}

const open = (screens) => screens.filter(([path]) => !path.includes(":")).map(([, Page]) => Page);
const HOME = [CandidateGate, CandidateLayout, CANDIDATE[0][1], CompanyGate, CompanyLayout, COMPANY[0][1], AdminLayout, ADMIN[0][1]];

/** Everything the sidebar of a role leads to. */
export const WORKSPACE = {
  [ROLES.CANDIDATE]: open(CANDIDATE),
  [ROLES.COMPANY]: open(COMPANY),
  [ROLES.ADMIN]: open(ADMIN),
};

/** Where people go from a public screen. */
export const NEXT = {
  "/": [LoginPage, RegisterPage],
  "/login": [...HOME, RegisterPage],
  "/register": [VerifyEmailPage, LoginPage],
  "/verify-email": [LoginPage],
};
