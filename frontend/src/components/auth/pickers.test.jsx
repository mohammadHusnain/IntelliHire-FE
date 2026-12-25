import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountType from "./AccountType";
import PasswordRules from "./PasswordRules";
import RolePicker from "./RolePicker";
import SkillPicker from "./SkillPicker";

const onPoint = vi.fn();
const onSubmit = vi.fn((e) => e.preventDefault());

function Role() {
  const [role, setRole] = useState("");
  return <form onSubmit={onSubmit}><RolePicker value={role} onChange={setRole} onPoint={onPoint} /><button>Next</button></form>;
}

function Skills({ role }) {
  const [skills, setSkills] = useState([]);
  return <SkillPicker role={role} skills={skills} max={2} onToggle={(s) => setSkills((all) => (all.includes(s) ? all.filter((x) => x !== s) : [...all, s]))} />;
}

describe("RolePicker", () => {
  it("is used with the keyboard alone: open, search, choose, and go on from the same place", async () => {
    render(<Role />);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("data an");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    const button = screen.getByRole("button", { name: /target role data analyst/i });
    expect(button).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("tells which role is looked at, and closes on Escape without choosing", async () => {
    render(<Role />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /search or select a role/i }));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    const second = screen.getAllByRole("option")[1];
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-activedescendant", second.id);
    expect(onPoint).toHaveBeenLastCalledWith(second.textContent);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onPoint).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("button", { name: /search or select a role/i })).toHaveFocus();
  });

  it("says when nothing fits, and closes when the form is left", async () => {
    render(<Role />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /search or select a role/i }));
    await user.keyboard("astronaut");
    expect(screen.getByRole("status")).toHaveTextContent("No role matches “astronaut”");
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("SkillPicker", () => {
  it("offers the skills of the role, keeps the chosen ones on top and stops at the limit", async () => {
    render(<Skills role="Frontend Developer" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "+ React" }));
    await user.click(screen.getByRole("button", { name: "+ Vue.js" }));
    const chosen = screen.getByRole("list", { name: "Chosen skills" });
    expect(within(chosen).getAllByRole("button").map((b) => b.textContent.trim())).toEqual(["React", "Vue.js"]);
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Angular" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Remove React" }));
    expect(screen.getByRole("button", { name: "+ Angular" })).toBeEnabled();
  });
});

describe("AccountType", () => {
  it("is one group of radio buttons", async () => {
    const onChange = vi.fn();
    render(<AccountType value="individual" onChange={onChange} />);
    const user = userEvent.setup();
    expect(screen.getByRole("group", { name: "I want to" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /practise interviews/i })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: /hire talent/i }));
    expect(onChange).toHaveBeenCalledWith("company");
  });
});

describe("PasswordRules", () => {
  const rule = (text) => screen.getByText(text).closest("li");

  it("ticks what the server asks for while you type", () => {
    const { rerender } = render(<PasswordRules password="1234567" />);
    expect(rule("At least 8 characters")).toHaveTextContent("not yet");
    expect(rule("Not only numbers")).toHaveTextContent("not yet");
    rerender(<PasswordRules password="Sunny-Day-4711" />);
    expect(rule("At least 8 characters")).toHaveTextContent("done");
    expect(rule("Not only numbers")).toHaveTextContent("done");
    expect(screen.getByText("Strong")).toBeInTheDocument();
  });
});
