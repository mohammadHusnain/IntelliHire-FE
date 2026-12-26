import { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, GuestRoute, RoleProtectedRoute } from "@/components/auth";
import { ROLES } from "@/config/routes";
import {
  ADMIN, AdminLayout, CANDIDATE, CANDIDATE_FOCUS, COMPANY, COMPANY_FOCUS, CandidateGate, CandidateLayout, CompanyGate, CompanyLayout, GUEST, NotFoundPage, PUBLIC,
} from "@/config/pages";
import PortalArea from "@/components/app/shell/PortalArea";
import { Loader2 } from "lucide-react";
import Preloader from "@/components/app/Preloader";
import Toaster from "@/components/shared/Toaster";

// ─── Suspense Fallback ──────────────────────────────────────────────────────
function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <Loader2 className="animate-spin text-[#F04E23]" size={28} />
    </div>
  );
}

const screens = (list) => list.map(([path, Page]) => <Route key={path} path={path} element={<Page />} />);

// ─── App ────────────────────────────────────────────────────────────────────
// The screens themselves are listed in config/pages.js.
function App() {
  return (
    <BrowserRouter>
      <PortalArea />
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* ── Public Routes ── */}
            {screens(PUBLIC)}
            {GUEST.map(([path, Page]) => <Route key={path} path={path} element={<GuestRoute><Page /></GuestRoute>} />)}

            {/* ── Candidate Routes (role-guarded) ── */}
            <Route element={<RoleProtectedRoute allowedRoles={[ROLES.CANDIDATE]} />}>
              <Route element={<CandidateGate />}>
                {screens(CANDIDATE_FOCUS)}
                <Route element={<CandidateLayout />}>
                  {screens(CANDIDATE)}
                  <Route path="/candidate" element={<Navigate to="/candidate/dashboard" replace />} />
                </Route>
              </Route>
            </Route>

            {/* ── Company Routes (role-guarded) ── */}
            <Route element={<RoleProtectedRoute allowedRoles={[ROLES.COMPANY]} />}>
              <Route element={<CompanyGate />}>
                {screens(COMPANY_FOCUS)}
                <Route element={<CompanyLayout />}>
                  {screens(COMPANY)}
                  <Route path="/company" element={<Navigate to="/company/dashboard" replace />} />
                </Route>
              </Route>
            </Route>

            {/* ── Admin Routes (role-guarded) ── */}
            <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
              <Route element={<AdminLayout />}>
                {screens(ADMIN)}
                <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              </Route>
            </Route>

            {/* ── Catch-all 404 ── */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        <Preloader />
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
