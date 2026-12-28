import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "@/test/server";
import { detail, json, route } from "@/test/fixtures";
import { renderRoutes } from "@/test/utils";
import RegisterPage from "./RegisterPage";
import { api } from "@/api/client";
import { prepareLogo } from "@/lib/logoFile";

vi.mock("@/lib/logoFile", async (original) => ({ ...(await original()), prepareLogo: vi.fn(async () => ({ file: new File(["png"], "logo.png", { type: "image/png" }), url: "data:image/png;base64,AA" })) }));

const routes = { "/register": <RegisterPage />, "/verify-email": <div>VERIFY PAGE</div> };
const cont = () => screen.getByRole("button", { name: /continue|create account/i });

// jsdom has no scrolling
window.scrollTo = vi.fn();

async function accountStep(user, kind) {
  await user.click(screen.getByRole("radio", { name: kind === "company" ? /hire talent/i : /practise interviews/i }));
  await user.type(screen.getByLabelText("Full name"), "Sara Malik");
  await user.type(screen.getByLabelText(kind === "company" ? "Work email" : "Email"), "sara@example.com");
  await user.type(screen.getByLabelText("Password"), "Sunny-Day-4711");
  await user.type(screen.getByLabelText("Confirm password"), "Sunny-Day-4711");
  await user.click(cont());
}

async function candidateSteps(user, file = new File(["%PDF-1.4"], "cv.pdf", { type: "application/pdf" })) {
  await accountStep(user, "candidate");
  await user.click(await screen.findByRole("button", { name: /search or select a role/i }));
  await user.click((await screen.findAllByRole("option"))[0]);
  await user.click((await screen.findAllByRole("button", { name: /^\+ / }))[0]);
  await user.click(cont());
  await user.type(await screen.findByLabelText("LinkedIn profile"), "https://linkedin.com/in/sara");
  await user.type(screen.getByLabelText("GitHub profile"), "https://github.com/sara");
  await user.upload(document.querySelector('input[type="file"]'), file);
  await user.click(cont());
  await screen.findByRole("button", { name: /create account/i });
}

describe("RegisterPage", () => {
  it("validates the first step locally", async () => {
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await user.click(cont());
    expect(await screen.findByText("Choose an account type to continue")).toBeInTheDocument();
    expect(screen.getByText("Full name is required")).toBeInTheDocument();
  });

  it("goes to the first wrong field, and to the title of a new step", async () => {
    renderRoutes(routes, "/register?role=company");
    const user = userEvent.setup();
    await user.click(cont());
    expect(screen.getByLabelText("Full name")).toHaveFocus();
    await accountStep(user, "company");
    expect(await screen.findByRole("heading", { name: "Company details" })).toHaveFocus();
  });

  it("opens a finished step again with the answers kept, and hides the way to Log in while there are any", async () => {
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    await accountStep(user, "candidate");
    expect(screen.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to Account" }));
    expect(screen.getByLabelText("Full name")).toHaveValue("Sara Malik");
    expect(screen.getByRole("radio", { name: /practise interviews/i })).toBeChecked();
  });

  it.each([
    ["starts with the role picked on the landing page", "Data+Analyst", /data analyst/i],
    ["ignores a picked role that is not in the list", "Nonsense", /search or select a role/i],
  ])("%s", async (_, target, shown) => {
    renderRoutes(routes, `/register?role=individual&target=${target}`);
    await accountStep(userEvent.setup(), "candidate");
    expect(await screen.findByRole("button", { name: shown })).toBeInTheDocument();
  });

  it("registers a candidate with the profile answers and the CV, then goes to verify their email", async () => {
    let form;
    server.use(route.post("/auth/register/candidate/", async ({ request }) => ((form = await request.formData()), json({ detail: "ok" }, 201))));
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await candidateSteps(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByText("VERIFY PAGE")).toBeInTheDocument();
    expect(form.get("full_name")).toBe("Sara Malik");
    expect(form.get("email")).toBe("sara@example.com");
    expect(form.get("linkedin_url")).toBe("https://linkedin.com/in/sara");
    expect(form.get("target_role")).toBeTruthy();
    expect(form.getAll("skills").length).toBe(1);
    expect(form.get("resume")).toBeTruthy();
  });

  it("puts a server error on the right input and returns to the step that holds it", async () => {
    server.use(route.post("/auth/register/candidate/", () => json({ email: ["A user with this email already exists."] }, 400)));
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await candidateSteps(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByText("A user with this email already exists.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("sara@example.com"); // back on step 1, nothing lost
  });

  it("shows a throttle message and keeps the form so the user can retry", async () => {
    server.use(route.post("/auth/register/candidate/", () => detail(429, "Request was throttled. Expected available in 120 seconds.", "throttled")));
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await candidateSteps(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByText(/throttled|too many|try again/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create account/i })).toBeEnabled();
  });

  it("refuses a CV that is not a PDF or DOCX before sending anything", async () => {
    renderRoutes(routes, "/register");
    const user = userEvent.setup({ applyAccept: false });
    await accountStep(user, "candidate");
    await user.click(await screen.findByRole("button", { name: /search or select a role/i }));
    await user.click((await screen.findAllByRole("option"))[0]);
    await user.click((await screen.findAllByRole("button", { name: /^\+ / }))[0]);
    await user.click(cont());
    await user.type(await screen.findByLabelText("LinkedIn profile"), "https://linkedin.com/in/sara");
    await user.type(screen.getByLabelText("GitHub profile"), "https://github.com/sara");
    await user.upload(document.querySelector('input[type="file"]'), new File(["x"], "cv.exe"));
    expect(await screen.findByText("Upload a PDF or DOCX file")).toBeInTheDocument();
  });

  it("registers a company with the admin phone number", async () => {
    let body;
    server.use(route.post("/auth/register/company/", async ({ request }) => ((body = await request.json()), json({ detail: "ok" }, 201))));
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await accountStep(user, "company");
    await user.type(await screen.findByLabelText("Company name"), "Acme Inc.");
    await user.selectOptions(screen.getByLabelText("Industry"), screen.getAllByRole("option")[1]);
    await user.type(screen.getByLabelText("Your phone number"), "+92 300 1234567");
    await user.click(cont());
    expect(await screen.findByText("VERIFY PAGE")).toBeInTheDocument();
    expect(body).toMatchObject({ company_name: "Acme Inc.", official_email: "sara@example.com", admin_full_name: "Sara Malik", admin_phone: "+92 300 1234567" });
    expect(Object.keys(body).filter((key) => /logo|color/.test(key))).toEqual([]); // both are optional
  });

  it("sends the logo and the colours that were chosen, and a logo that cannot be read stops nothing", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ detail: "ok" });
    renderRoutes(routes, "/register");
    const user = userEvent.setup();
    await accountStep(user, "company");
    await user.type(await screen.findByLabelText("Company name"), "Acme Inc.");
    await user.selectOptions(screen.getByLabelText("Industry"), screen.getAllByRole("option")[1]);
    await user.type(screen.getByLabelText("Your phone number"), "+92 300 1234567");
    prepareLogo.mockRejectedValueOnce(new Error("This image looks empty. Choose another one."));
    await user.upload(screen.getByLabelText("Logo file"), new File(["x"], "a.webp", { type: "image/webp" }));
    expect(await screen.findByText("This image looks empty. Choose another one.")).toBeInTheDocument();
    await user.upload(screen.getByLabelText("Logo file"), new File(["x"], "b.webp", { type: "image/webp" }));
    expect(await screen.findByAltText("Company logo preview")).toBeInTheDocument();
    expect(screen.queryByText("This image looks empty. Choose another one.")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Primary colour"), "#b8812e");
    await user.click(cont());
    expect(await screen.findByText("VERIFY PAGE")).toBeInTheDocument();
    const [url, sent] = post.mock.lastCall;
    post.mockRestore();
    expect(url).toBe("/auth/register/company/");
    expect(sent.get("logo").name).toBe("logo.png");
    expect([sent.get("company_name"), sent.get("primary_color"), sent.has("secondary_color")]).toEqual(["Acme Inc.", "#B8812E", false]);
  });
});
