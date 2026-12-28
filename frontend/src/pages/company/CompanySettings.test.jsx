import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { offered } from "@/test/utils";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { apiCompanyProfile, detail, json, route } from "@/test/fixtures";
import { useToastStore } from "@/store/toastStore";
import { useAuthStore } from "@/store/authStore";
import { useCompanyStore } from "@/store/companyStore";
import { getTokens, setTokens } from "@/api/tokenStorage";
import RoleProtectedRoute from "@/components/auth/RoleProtectedRoute";
import CompanySettings from "./CompanySettings";
import { useCompanyTheme } from "@/hooks/useCompanyTheme";
import { prepareLogo } from "@/lib/logoFile";

// jsdom cannot draw: what the pictures become is checked in lib/logoFile.test.js and in a browser.
vi.mock("@/lib/logoFile", async (original) => ({ ...(await original()), prepareLogo: vi.fn(async (file) => ({ file, url: "data:," })) }));

function mount() {
  setTokens({ access: "a", refresh: "r" });
  const account = { id: "c1", role: "company", status: "active", name: "Ali", email: "hr@acme.example", companyName: "Acme" };
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
  useCompanyStore.getState().actions.ensure(account); // the company layout does this before the page renders
  return render(
    <MemoryRouter initialEntries={["/s"]}>
      <Routes>
        <Route element={<RoleProtectedRoute allowedRoles={["company"]} />}>
          <Route path="/s" element={<CompanySettings />} />
        </Route>
        <Route path="/login" element={<div>LOGIN PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function submit(user, current, next) {
  await user.type(screen.getByLabelText("Current password"), current);
  await user.type(screen.getByLabelText("New password"), next);
  await user.type(screen.getByLabelText("Confirm new password"), next);
  await user.click(screen.getByRole("button", { name: /update password/i }));
}

describe("CompanySettings: change password (real API)", () => {
  it("signs out and goes to the login page after the server accepts the change", async () => {
    let body;
    server.use(
      route.post("/auth/password/change/", async ({ request }) => ((body = await request.json()), json({ detail: "ok" }))),
      route.post("/auth/logout/", () => json({ detail: "ok" })),
    );
    mount();
    const tab = screen.queryByRole("button", { name: /security/i });
    const user = userEvent.setup();
    if (tab) await user.click(tab);
    await submit(user, "Old-pass-1234", "N3w-pass-9921");
    expect(await screen.findByText("LOGIN PAGE")).toBeInTheDocument();
    expect(body).toEqual({ old_password: "Old-pass-1234", new_password: "N3w-pass-9921" });
    expect(getTokens()).toBeNull();
  });

  it("shows a wrong current password on its field and stays signed in", async () => {
    server.use(route.post("/auth/password/change/", () => json({ old_password: ["Current password is incorrect."] }, 400)));
    mount();
    const tab = screen.queryByRole("button", { name: /security/i });
    const user = userEvent.setup();
    if (tab) await user.click(tab);
    await submit(user, "wrong", "N3w-pass-9921");
    expect(await screen.findByText("Current password is incorrect.")).toBeInTheDocument();
    expect(getTokens()).not.toBeNull();
  });
});

// ── Company profile (real API) ──────────────────────────────────────────────────

const toasts = () => useToastStore.getState().toasts.map((t) => t.title);

function mountProfile({ memberRole = "admin", profile = apiCompanyProfile({ headquarters: "Lahore", company_size: "11-50" }), handlers = [] } = {}) {
  setTokens({ access: "a", refresh: "r" });
  const account = { id: "c1", role: "company", status: "active", name: "Ali", email: "ali@acme.example", memberRole, companyName: "Acme" };
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
  useCompanyStore.getState().actions.hydrateProfile(account, {
    companyName: profile.name, industry: profile.industry, companySize: profile.company_size, website: profile.website, description: profile.description,
    location: profile.headquarters, phone: profile.contact_phone, logo: profile.logo, ownerName: "Ali", email: profile.official_email, createdAt: Date.parse(profile.created_at),
  });
  server.use(...handlers);
  return render(
    <MemoryRouter initialEntries={["/s"]}>
      <Routes>
        <Route element={<RoleProtectedRoute allowedRoles={["company"]} />}>
          <Route path="/s" element={<CompanySettings />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("CompanySettings: company profile (real API)", () => {
  it("shows the server profile and the backend's company sizes", async () => {
    mountProfile();
    expect(screen.getByLabelText("Company name")).toHaveValue("Acme");
    expect(screen.getByLabelText("Location")).toHaveValue("Lahore");
    const size = screen.getByLabelText("Team size");
    expect(size).toHaveTextContent("11–50 employees");
    expect(await offered(userEvent.setup(), size)).toContain("1,000+ employees");
    expect(screen.getByLabelText("Contact phone")).toHaveValue("+92 300 1234567");
  });

  it("shows when the company registered ('member since')", async () => {
    mountProfile();
    await userEvent.setup().click(screen.getByRole("button", { name: /security/i }));
    expect(screen.getByText("Member since")).toBeInTheDocument();
    expect(screen.getByText(/January.*2026|2026.*January/)).toBeInTheDocument();
  });

  it("shows the data export to the company admin only", () => {
    mountProfile();
    expect(screen.getByRole("button", { name: /notifications/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /your data/i })).toBeInTheDocument();
  });

  it("hides the data export from everyone but the company admin", () => {
    mountProfile({ memberRole: "recruiter" });
    expect(screen.queryByRole("button", { name: /your data/i })).not.toBeInTheDocument();
  });

  it("downloads the export from the server", async () => {
    let asked = false;
    mountProfile({ handlers: [route.get("/company/export/", () => ((asked = true), json({ company: { name: "Acme" } })))] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /your data/i }));
    await user.click(await screen.findByRole("button", { name: /download json/i }));
    await waitFor(() => expect(asked).toBe(true));
  });

  it("loads and saves the new-applicant notification preference", async () => {
    let body;
    mountProfile({ handlers: [
      route.get("/notifications/preferences/", () => json({ notify_applicants: true })),
      route.patch("/notifications/preferences/", async ({ request }) => ((body = await request.json()), json({ notify_applicants: false }))),
    ] });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /notifications/i }));
    const toggle = await screen.findByRole("switch", { name: "New applicants" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);
    await waitFor(() => expect(body).toEqual({ notify_applicants: false }));
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("sends only the changed field", async () => {
    let body;
    mountProfile({ handlers: [route.patch("/company/profile/", async ({ request }) => ((body = await request.json()), json(apiCompanyProfile({ headquarters: "Karachi", company_size: "11-50" }))))] });
    const user = userEvent.setup();
    const location = screen.getByLabelText("Location");
    await user.clear(location);
    await user.type(location, "Karachi");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toasts()).toContain("Company profile saved"));
    expect(body).toEqual({ headquarters: "Karachi" });
  });

  it("puts a taken company name on its field and keeps the draft", async () => {
    mountProfile({ handlers: [route.patch("/company/profile/", () => json({ name: ["A company with this name is already registered."] }, 400))] });
    const user = userEvent.setup();
    const name = screen.getByLabelText("Company name");
    await user.clear(name);
    await user.type(name, "Taken Inc");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("A company with this name is already registered.")).toBeInTheDocument();
    expect(screen.getByLabelText("Company name")).toHaveValue("Taken Inc");
    expect(toasts()).toContain("Profile not saved");
  });

  it("shows the server's phone error on the phone field", async () => {
    mountProfile({ handlers: [route.patch("/company/profile/", () => json({ contact_phone: ["Enter a valid phone number."] }, 400))] });
    const user = userEvent.setup();
    const phone = screen.getByLabelText("Contact phone");
    await user.clear(phone);
    await user.type(phone, "abc");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Enter a valid phone number.")).toBeInTheDocument();
  });

  it("saves the person's own name on their account, and the header follows", async () => {
    let body;
    let companyCalled = false;
    mountProfile({ handlers: [
      route.patch("/auth/me/", async ({ request }) => ((body = await request.json()), json({ id: "c1", email: "ali@acme.example", full_name: body.full_name, role: "company_admin", status: "active", company: { id: "k1", name: "Acme", member_role: "admin", status: "approved" } }))),
      route.patch("/company/profile/", () => ((companyCalled = true), json(apiCompanyProfile()))),
    ] });
    const user = userEvent.setup();
    const name = screen.getByLabelText("Your name");
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Your name is required")).toBeInTheDocument();
    expect(body).toBeUndefined();
    await user.type(name, "Ali Khan ");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toasts()).toContain("Company profile saved"));
    expect(body).toEqual({ full_name: "Ali Khan" });
    expect(companyCalled).toBe(false);
    expect(useCompanyStore.getState().records.c1.profile.ownerName).toBe("Ali Khan");
    expect(useAuthStore.getState().user.name).toBe("Ali Khan");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("a new logo is saved at once and leaves nothing unsaved in the form", async () => {
    mountProfile({ handlers: [route.patch("/company/profile/", () => json(apiCompanyProfile({ headquarters: "Lahore", company_size: "11-50", logo: "http://x/new.png", profile_completion: 100 })))] });
    await userEvent.setup().upload(document.querySelector('input[type="file"]'), new File(["x"], "logo.png", { type: "image/png" }));
    await waitFor(() => expect(toasts()).toContain("Logo updated"));
    expect(useCompanyStore.getState().records.c1.profile.logo).toBe("http://x/new.png");
    expect(screen.queryByText("Not saved yet")).not.toBeInTheDocument();
  });

  it("a 403 on save is reported, never shown as saved", async () => {
    mountProfile({ handlers: [route.patch("/company/profile/", () => detail(403, "Unauthorized access.", "permission_denied"))] });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Website"), "https://acme.example");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toasts()).toContain("Profile not saved"));
    expect(toasts()).not.toContain("Company profile saved");
  });

  it("a non-admin member sees the profile read-only", () => {
    mountProfile({ memberRole: "recruiter" });
    expect(screen.getByLabelText("Company name")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(screen.getByText(/only a company admin can change/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upload|replace/i })).not.toBeInTheDocument();
  });

  it("takes any kind of image, and says why one cannot be used before any upload", async () => {
    let called = false;
    mountProfile({ handlers: [route.patch("/company/profile/", () => ((called = true), json(apiCompanyProfile())))] });
    const input = document.querySelector('input[type="file"]');
    prepareLogo.mockRejectedValueOnce(new Error("Choose an image under 10 MB."));
    await userEvent.setup().upload(input, new File(["x"], "logo.webp", { type: "image/webp" }));
    await waitFor(() => expect(toasts()).toContain("Couldn't update the logo"));
    expect(useToastStore.getState().toasts.at(-1).message).toBe("Choose an image under 10 MB.");
    expect(called).toBe(false);
    await userEvent.setup().upload(input, new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }));
    await waitFor(() => expect(called).toBe(true));
  });

  it("uploads a valid logo and shows it", async () => {
    mountProfile({ handlers: [route.patch("/company/profile/", () => json(apiCompanyProfile({ logo: "http://api.test/media/logo.png" })))] });
    await userEvent.setup().upload(document.querySelector('input[type="file"]'), new File([new Uint8Array([137, 80])], "logo.png", { type: "image/png" }));
    await waitFor(() => expect(toasts()).toContain("Logo updated"));
    expect(await screen.findByAltText("Company logo")).toHaveAttribute("src", "http://api.test/media/logo.png");
  });
});

describe("CompanySettings: brand colours", () => {
  const Theme = () => <output data-testid="theme">{JSON.stringify(useCompanyTheme().vars)}</output>;
  const theme = () => JSON.parse(screen.getByTestId("theme").textContent);
  const withColors = (primary_color, secondary_color) => apiCompanyProfile({ headquarters: "Lahore", company_size: "11-50", primary_color, secondary_color });

  it("the workspace follows while choosing, keeps the colours once saved, and can go back to ours", async () => {
    const sent = [];
    mountProfile({ handlers: [route.patch("/company/profile/", async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      return json(withColors(body.primary_color, body.secondary_color));
    })] });
    const page = render(<Theme />);
    const user = userEvent.setup();
    expect(theme()).toEqual({});
    expect(screen.queryByRole("button", { name: "Use IntelliHire colours" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Primary colour"), "b8812e");
    await user.type(screen.getByLabelText("Secondary colour"), "#3b2412");
    expect(theme()).toMatchObject({ "--orange": "#B8812E", "--side": "#3B2412" });
    expect(sent).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toasts()).toContain("Company profile saved"));
    expect(sent).toEqual([{ primary_color: "#B8812E", secondary_color: "#3B2412" }]);
    expect(useCompanyStore.getState().records.c1.profile).toMatchObject({ primaryColor: "#B8812E", secondaryColor: "#3B2412" });

    await user.click(screen.getByRole("button", { name: "Use IntelliHire colours" }));
    expect(theme()).toEqual({});
    expect(screen.getByLabelText("Primary colour")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sent[1]).toEqual({ primary_color: "", secondary_color: "" }));
    page.unmount();
  });

  it("colours that were not saved are gone when Settings is left", async () => {
    const page = mountProfile();
    render(<Theme />);
    await userEvent.setup().type(screen.getByLabelText("Primary colour"), "#112233");
    expect(theme()).toHaveProperty("--orange", "#112233");
    page.unmount();
    await waitFor(() => expect(theme()).toEqual({}));
  });

  it("a half-typed code changes nothing, and only an admin can choose", async () => {
    const page = mountProfile();
    render(<Theme />);
    const user = userEvent.setup();
    const box = screen.getByLabelText("Primary colour");
    await user.type(box, "#1122");
    expect(theme()).toEqual({});
    await user.tab();
    expect(box).toHaveValue("");
    page.unmount();
    mountProfile({ memberRole: "recruiter" });
    expect(screen.getByLabelText("Primary colour")).toBeDisabled();
    expect(screen.getByLabelText("Pick the secondary colour")).toBeDisabled();
  });
});
