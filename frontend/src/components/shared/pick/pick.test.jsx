import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "@/components/app/primitives";
import DateField from "./DateField";
import Select from "./Select";
import SuggestField from "./SuggestField";

const STATUSES = [{ value: "", label: "All" }, { value: "pending", label: "Pending", tone: "warning" }, { value: "accepted", label: "Accepted" }, { value: "archived", label: "Archived", disabled: true }, { value: "revoked", label: "Revoked" }];
const CITIES = ["Lahore", "Karachi", "Islamabad", "Multan", "Quetta", "Peshawar", "Sialkot", "Gujrat", "Sukkur", "Larkana"];
const onChange = vi.fn();
function Box({ of: Of = Select, start = "", ...props }) {
  const [value, setValue] = useState(start);
  return <Of label="Status" value={value} onChange={(v) => { onChange(v); setValue(v); }} {...props} />;
}
const box = () => screen.getByRole("combobox", { name: "Status" });
const rows = () => screen.getAllByRole("option").map((o) => o.textContent);
const lit = () => document.querySelector("[data-active]")?.textContent;
beforeEach(() => onChange.mockClear());

describe("Select", () => {
  it("shows what is picked, opens on a click and picks one", async () => {
    const user = userEvent.setup();
    render(<Box options={STATUSES} start="pending" />);
    expect(box()).toHaveTextContent("Pending");
    expect(box()).toHaveAttribute("aria-expanded", "false");
    await user.click(box());
    expect(rows()).toEqual(["All", "Pending", "Accepted", "Archived", "Revoked"]);
    expect(screen.getByRole("option", { name: "Pending" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("option", { name: "Archived" })); // cannot be picked
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("option", { name: "Revoked" }));
    expect(onChange.mock.calls).toEqual([["revoked"]]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(box()).toHaveTextContent("Revoked");
    expect(box()).toHaveFocus();
  });

  it("works with the keyboard alone", async () => {
    const user = userEvent.setup();
    render(<Box options={STATUSES} />);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(lit()).toBe("All");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}"); // over the one that cannot be picked
    expect(lit()).toBe("Revoked");
    expect(document.getElementById(box().getAttribute("aria-activedescendant"))).toHaveTextContent("Revoked");
    await user.keyboard("{Home}");
    expect(lit()).toBe("All");
    await user.keyboard("{End}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("revoked");
    await user.keyboard("a"); // opens it at the first word with an A, then the next
    expect(lit()).toBe("All");
    await user.keyboard("a");
    expect(lit()).toBe("Accepted");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(box()).toHaveTextContent("Revoked");
  });

  it("closes on a press elsewhere and when it is left with Tab", async () => {
    const user = userEvent.setup();
    render(<><Box options={STATUSES} /><button>Next</button></>);
    await user.click(box());
    await user.click(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.click(box());
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
  });

  it("a long list can be searched", async () => {
    const user = userEvent.setup();
    render(<Box options={CITIES} searchLabel="Search cities" placeholder="Choose a city" />);
    expect(box()).toHaveTextContent("Choose a city");
    await user.click(box());
    const search = screen.getByRole("combobox", { name: "Search cities" });
    expect(search).toHaveFocus();
    await user.type(search, "zzz");
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "an");
    expect(rows()).toEqual(["Multan", "Larkana"]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange.mock.calls).toEqual([["Larkana"]]);
    expect(box()).toHaveFocus();
  });

  it("Escape in a dialog closes the list first, and only then the dialog", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog title="Invite" onClose={onClose}><Box options={STATUSES} /></Dialog>);
    await user.click(box());
    expect(within(screen.getByRole("dialog")).getByRole("listbox")).toBeInTheDocument(); // drawn inside the dialog
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays shut when it is disabled", async () => {
    render(<Box options={STATUSES} disabled />);
    await userEvent.setup().click(box());
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("SuggestField", () => {
  it("offers what matches, and any other word may be written", async () => {
    const user = userEvent.setup();
    function Field() {
      const [value, setValue] = useState("");
      return <SuggestField label="City" options={CITIES} value={value} onChange={(e) => setValue(e.target.value)} onPick={setValue} />;
    }
    render(<Field />);
    const city = screen.getByLabelText("City");
    await user.type(city, "si");
    expect(rows()).toEqual(["Sialkot"]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(city).toHaveValue("Sialkot");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.clear(city);
    await user.type(city, "Hunza");
    expect(city).toHaveValue("Hunza");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("DateField", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 29, 10) }));
  afterEach(() => vi.useRealTimers());
  const field = () => screen.getByLabelText("Status");
  const calendar = () => screen.getByRole("button", { name: "Open the calendar" });

  it("opens on the picked month, and a day can be picked with the mouse", async () => {
    const user = userEvent.setup();
    render(<Box of={DateField} start="2026-02-10" min="2026-02-05" />);
    await user.click(calendar());
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /10 February 2026/ })).toHaveFocus();
    await user.click(screen.getByRole("gridcell", { name: /\b4 February 2026/ })); // before the first allowed day
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await user.click(screen.getByRole("gridcell", { name: /\b31 March 2026/ }));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-31");
    expect(field()).toHaveValue("2026-03-31");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calendar()).toHaveFocus();
  });

  it("`future` leaves the past out", async () => {
    const user = userEvent.setup();
    render(<Box of={DateField} future />);
    await user.click(calendar());
    expect(screen.getByRole("gridcell", { name: /28 December 2026/ })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("gridcell", { name: /28 December 2026/ }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("gridcell", { name: /29 December 2026/ }));
    expect(onChange.mock.calls).toEqual([["2026-12-29"]]);
  });

  it("moves with the keys, keeps to short months, and has Today and Clear", async () => {
    const user = userEvent.setup();
    render(<Box of={DateField} start="2026-01-31" />);
    await user.click(calendar());
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("gridcell", { name: /28 February 2026/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("2026-03-01");
    await user.click(calendar());
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12-29");
    await user.click(calendar());
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    await user.click(calendar());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("with an hour: a day starts at its last minute, and the hour can be changed", async () => {
    const user = userEvent.setup();
    render(<Box of={DateField} time />);
    await user.click(calendar());
    await user.click(screen.getByRole("gridcell", { name: /30 December 2026/ }));
    expect(onChange).toHaveBeenLastCalledWith("2026-12-30T23:59");
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "17:30" } });
    expect(onChange).toHaveBeenLastCalledWith("2026-12-30T17:30");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(field()).toHaveValue("2026-12-30T17:30");
  });
});
