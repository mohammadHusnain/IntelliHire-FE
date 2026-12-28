import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "@/test/server";
import { apiJobRow, detail, json, paged, route } from "@/test/fixtures";
import { Where } from "@/test/utils";
import { useAuthStore } from "@/store/authStore";
import { useCompanyStore } from "@/store/companyStore";
import { setTokens } from "@/api/tokenStorage";
import CompanyLayout from "./CompanyLayout";

describe("CompanyLayout command palette (real roles)", () => {
  it("lists the company's real open roles and opens one on its preview page", async () => {
    setTokens({ access: "a", refresh: "r" });
    const account = { id: "u1", role: "company", status: "active", name: "Ali", email: "ali@acme.example", memberRole: "admin", companyStatus: "approved" };
    useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
    useCompanyStore.getState().actions.hydrateProfile(account, { companyName: "Acme", ownerName: "Ali", email: "o@acme.example" });
    server.use(
      route.get("/jobs/", () => paged([apiJobRow({ id: "j1", title: "Backend Engineer" }), apiJobRow({ id: "j2", title: "Expired One", days_left: 0 })])),
      route.get("/notifications/unread-count/", () => json({ count: 0 })),
    );
    render(
      <MemoryRouter initialEntries={["/company/dashboard"]}>
        <Routes>
          <Route element={<CompanyLayout />}>
            <Route path="/company/dashboard" element={<div>DASH</div>} />
          </Route>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    await screen.findByText("DASH");
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    await user.keyboard("{Control>}k{/Control}");
    const item = await screen.findByText("Backend Engineer");
    expect(screen.queryByText("Expired One")).not.toBeInTheDocument();
    await user.click(item);
    expect(await screen.findByTestId("where")).toHaveTextContent("/company/jobs/j1/preview");
  });
});

describe("CompanyLayout: who is offered 'Post a role'", () => {
  const setup = (memberRole) => {
    setTokens({ access: "a", refresh: "r" });
    const account = { id: "u1", role: "company", status: "active", name: "Ali", email: "ali@acme.example", memberRole, companyStatus: "approved" };
    useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
    useCompanyStore.getState().actions.hydrateProfile(account, { companyName: "Acme", ownerName: "Ali", email: "o@acme.example" });
    server.use(route.get("/jobs/", () => paged([])), route.get("/notifications/unread-count/", () => json({ count: 0 })));
    render(
      <MemoryRouter initialEntries={["/company/dashboard"]}>
        <Routes>
          <Route element={<CompanyLayout />}>
            <Route path="/company/dashboard" element={<div>DASH</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  };

  it.each(["admin", "hr_manager", "recruiter"])("a %s sees the shortcut", async (role) => {
    setup(role);
    await screen.findByText("DASH");
    expect(screen.getAllByRole("link", { name: /post a role/i }).length).toBeGreaterThan(0);
  });

  it("a viewer does not (the server would refuse them)", async () => {
    setup("viewer");
    await screen.findByText("DASH");
    expect(screen.queryByRole("link", { name: /post a role/i })).not.toBeInTheDocument();
  });
});

describe("CompanyLayout: the sidebar review badge", () => {
  function setupBadge(handler) {
    setTokens({ access: "a", refresh: "r" });
    const account = { id: "u1", role: "company", status: "active", name: "Ali", email: "ali@acme.example", memberRole: "admin", companyStatus: "approved" };
    useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
    useCompanyStore.getState().actions.hydrateProfile(account, { companyName: "Acme", ownerName: "Ali", email: "o@acme.example" });
    server.use(route.get("/jobs/", () => paged([])), route.get("/notifications/unread-count/", () => json({ count: 0 })), handler);
    render(
      <MemoryRouter initialEntries={["/company/dashboard"]}>
        <Routes>
          <Route element={<CompanyLayout />}>
            <Route path="/company/dashboard" element={<div>DASH</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it("shows how many applications wait for a first look (a count-only request for the whole company)", async () => {
    let q;
    setupBadge(route.get("/applications/", ({ request }) => ((q = Object.fromEntries(new URL(request.url).searchParams)), paged([], { count: 7 }))));
    await screen.findByText("DASH");
    await waitFor(() => expect(screen.getAllByText("7").length).toBeGreaterThan(0));
    expect(q).toEqual({ status: "submitted", page_size: "1", page: "1" });
  });

  it("shows no badge (rather than a wrong number) when the count cannot be read", async () => {
    setupBadge(route.get("/applications/", () => detail(500, "Something went wrong.", "server_error")));
    await screen.findByText("DASH");
    expect(screen.queryByText("7")).not.toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });
});

describe("CompanyLayout: the company logo", () => {
  it("shows a new logo in the sidebar and the header at once, and the initials when there is none", async () => {
    setTokens({ access: "a", refresh: "r" });
    const account = { id: "u1", role: "company", status: "active", name: "Ali", email: "ali@acme.example", memberRole: "admin", companyStatus: "approved" };
    useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: account });
    const save = (logo) => useCompanyStore.getState().actions.hydrateProfile(account, { companyName: "Acme", ownerName: "Ali", email: "o@acme.example", logo });
    save(null);
    const ours = () => screen.getAllByRole("link", { name: "IntelliHire home" });
    server.use(route.get("/jobs/", () => paged([])), route.get("/notifications/unread-count/", () => json({ count: 0 })));
    const { container } = render(
      <MemoryRouter initialEntries={["/company/dashboard"]}>
        <Routes>
          <Route element={<CompanyLayout />}>
            <Route path="/company/dashboard" element={<div>DASH</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText("DASH");
    const logos = (src) => container.querySelectorAll(`img[src="${src}"]`);
    expect(logos("/media/one.png")).toHaveLength(0);
    expect(screen.queryByText("Powered by")).not.toBeInTheDocument();
    expect(ours()).toHaveLength(1);

    act(() => save("/media/one.png"));
    // The company's own logo leads its menu; ours is small, at the bottom.
    expect(screen.getByRole("link", { name: "Acme dashboard" }).querySelector("img")).toHaveAttribute("src", "/media/one.png");
    expect(screen.getByText("Powered by")).toContainElement(ours()[0]);
    expect(logos("/media/one.png").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: "Account menu" }).querySelector("img")).toHaveAttribute("src", "/media/one.png");

    act(() => save("/media/two.png"));
    expect(logos("/media/one.png")).toHaveLength(0);
    // A logo that cannot be loaded gives way to the initials instead of a broken picture.
    fireEvent.error(screen.getByRole("button", { name: "Account menu" }).querySelector("img"));
    expect(screen.getByRole("button", { name: "Account menu" }).querySelector("img")).toBeNull();
    expect(screen.getByRole("button", { name: "Account menu" })).toHaveTextContent("Acme"); // the company, not the person
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByText(useAuthStore.getState().user.email)).toBeInTheDocument(); // the person, one click away
    fireEvent.error(screen.getByRole("link", { name: "Acme dashboard" }).querySelector("img"));
    expect(screen.queryByRole("link", { name: "Acme dashboard" })).not.toBeInTheDocument();
    expect(screen.queryByText("Powered by")).not.toBeInTheDocument();
  });
});
