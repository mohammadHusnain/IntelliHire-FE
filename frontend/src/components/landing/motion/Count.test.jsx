import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import Count, { Counted } from "./Count";

it("always has the real number in its text, and counts to it", () => {
  const { container } = render(<Count to={77} at={200} />);
  expect(container).toHaveTextContent(/^77$/);
  expect(container.firstChild.style.getPropertyValue("--to")).toBe("77");
});

it("counts what was reached in a sentence, not the whole it is measured against", () => {
  const { container } = render(<Counted>Strongest area at 82/100, structure in 4 of 6 answers.</Counted>);
  expect(container).toHaveTextContent("Strongest area at 82/100, structure in 4 of 6 answers.");
  expect([...container.querySelectorAll(".lp-count")].map((one) => one.textContent)).toEqual(["82", "4"]);
});
