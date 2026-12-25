import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import RoleSearch from "./RoleSearch";

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function mount(onPreview) {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<RoleSearch onPreview={onPreview} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), input: screen.getByRole("combobox", { name: /which role/i }) };
}
const target = () => new URLSearchParams(screen.getByTestId("where").textContent.split("?")[1]).get("target");

describe("RoleSearch", () => {
  it("carries the role chosen with the keyboard into sign-up", async () => {
    const preview = vi.fn();
    const { user, input } = mount(preview);
    await user.type(input, "data an");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: /data analyst/i })).toHaveAttribute("aria-selected", "true");
    expect(preview).toHaveBeenLastCalledWith("Data Analyst");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("where")).toHaveTextContent("/register?role=individual");
    expect(target()).toBe("Data Analyst");
  });

  it("carries a clicked role", async () => {
    const { user, input } = mount();
    await user.type(input, "devops");
    await user.click(screen.getByRole("option", { name: /devops engineer/i }));
    expect(target()).toBe("DevOps Engineer");
  });

  it("says when nothing matches and still opens sign-up, without a role", async () => {
    const { user, input } = mount();
    await user.type(input, "zzz");
    expect(screen.getByRole("status")).toHaveTextContent(/no role matches/i);
    await user.keyboard("{Enter}");
    expect(target()).toBeNull();
  });
});
