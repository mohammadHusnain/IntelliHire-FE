import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { server } from "@/test/server";
import { choose } from "@/test/utils";
import { apiAiUsageRow, json, paged, route } from "@/test/fixtures";
import { setTokens } from "@/api/tokenStorage";
import { useAuthStore } from "@/store/authStore";
import AdminReportsLive from "./AdminReportsLive";

const ANALYTICS = {
  interview_mix: { mock: 3, screening: 1 },
  score_distribution: { mock: { "0-10": 0, "60-70": 2, "70-80": 1 } },
  kpi_averages: { mock: { confidence: 6.5, communication: 7.25 } },
  most_practised_roles: [{ role: "Frontend Developer", sessions: 2 }],
  top_required_skills: [{ skill: "Python", jobs: 4 }],
  weekly_growth: [{ week: "2026-11-02", users: 4, companies: 1, applications: 0, interviews: 2 }, { week: "2026-11-09", users: 6, companies: 2, applications: 3, interviews: 1 }],
};

/** Opens the reports page; `aiUsage` switches to the AI usage tab first. */
async function mount({ rows = [apiAiUsageRow()], handlers = [], aiUsage = true } = {}) {
  setTokens({ access: "a", refresh: "r" });
  useAuthStore.setState({ isAuthenticated: true, isInitialized: true, user: { id: "admin", role: "admin", status: "active", name: "Admin" } });
  server.use(...handlers, route.get("/platform-admin/ai-usage/", () => paged(rows)), route.get("/platform-admin/analytics/", () => json(ANALYTICS)));
  render(<MemoryRouter><AdminReportsLive /></MemoryRouter>);
  if (aiUsage) await userEvent.setup().click(screen.getByRole("tab", { name: "AI usage" }));
}

describe("AdminReportsLive: platform analytics", () => {
  it("opens on the analytics with the server's numbers", async () => {
    await mount({ aiUsage: false });
    expect(await screen.findByText("Weekly growth")).toBeInTheDocument();
    expect(screen.getByText("Frontend Developer")).toBeInTheDocument();
    expect(screen.getByText("7.3")).toBeInTheDocument(); // communication 7.25, one decimal
    expect(screen.getByText("10 in 12 weeks")).toBeInTheDocument(); // users 4 + 6
  });
});

describe("AdminReportsLive: the AI usage report", () => {
  it("shows a row per feature per day, with the server's numbers", async () => {
    await mount();
    expect((await screen.findAllByText("CV extract")).length).toBeGreaterThan(0);
    expect(screen.getByText("910 ms")).toBeInTheDocument();
    const byFeature = within(screen.getAllByRole("table").at(-1)); // the first one holds the chart's numbers
    expect(byFeature.getByText("1,000")).toBeInTheDocument(); // prompt + completion tokens
    await userEvent.setup().click(screen.getByText("Day by day"));
    expect(await screen.findAllByText("1 Jun 2026")).not.toHaveLength(0);
  });

  it("says plainly when there were no AI calls, rather than erroring", async () => {
    await mount({ rows: [] });
    expect(await screen.findByText("No AI calls in this range")).toBeInTheDocument();
  });

  it("filters by date and feature through the server", async () => {
    const asked = [];
    await mount({ handlers: [route.get("/platform-admin/ai-usage/", ({ request }) => (asked.push(Object.fromEntries(new URL(request.url).searchParams)), paged([apiAiUsageRow()])))] });
    const user = userEvent.setup();
    (await screen.findAllByText("CV extract"))[0];
    await choose(user, screen.getByLabelText("Feature"), "cv_extract");
    await waitFor(() => expect(asked.at(-1).feature).toBe("cv_extract"));
    expect(asked[0]).toHaveProperty("from");
    expect(asked[0]).toHaveProperty("to");
  });

  it("flags a reversed date range", async () => {
    await mount();
    const user = userEvent.setup();
    (await screen.findAllByText("CV extract"))[0];
    await user.clear(screen.getByLabelText("From"));
    await user.type(screen.getByLabelText("From"), "2030-01-01");
    expect(await screen.findByRole("alert")).toHaveTextContent("start date is after the end date");
  });

  it("keeps the analytics on their own tab", async () => {
    await mount();
    (await screen.findAllByText("CV extract"))[0];
    expect(screen.queryByText(/score distribution/i)).not.toBeInTheDocument();
  });
});
