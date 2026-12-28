import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

/** Shows where the app navigated to, so tests can assert redirects. */
export function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}

/**
 * Renders `routes` (an object of path -> element) in a memory router starting at `start`.
 * Unlisted paths show their own pathname so a redirect is visible.
 */
export function renderRoutes(routes, start = "/") {
  return render(
    <MemoryRouter initialEntries={[start]}>
      <Routes>
        {Object.entries(routes).map(([path, element]) => (
          <Route key={path} path={path} element={element} />
        ))}
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Opens one of our drop-downs and picks an option by its value or its words, as a person does with the mouse. */
export async function choose(user, box, option) {
  await user.click(box);
  const list = document.getElementById(box.getAttribute("aria-controls"));
  const row = [...list.querySelectorAll('[role="option"]')].find((o) => o.dataset.value === option || o.textContent === option);
  if (!row) throw new Error(`"${option}" is not offered. There is: ${[...list.querySelectorAll('[role="option"]')].map((o) => o.textContent).join(", ")}`);
  await user.click(row);
}

/** Opens one of our drop-downs and gives the words of its options. It stays open. */
export async function offered(user, box) {
  await user.click(box);
  return [...document.getElementById(box.getAttribute("aria-controls")).querySelectorAll('[role="option"]')].map((o) => o.textContent);
}
