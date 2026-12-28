import { DEFAULT_COLORS, themeOf } from "@/lib/brandTheme";
import CompanyMark from "@/components/shared/CompanyMark";

// The portal's own colours (styles/portal.css), which a page outside the portal does not have.
const USUAL = {
  "--orange": DEFAULT_COLORS.primaryColor, "--on-brand": "#0D0D0D", "--brand-rgb": "255 90 31", "--deep-rgb": "13 13 13",
  "--side": DEFAULT_COLORS.secondaryColor, "--side-line": "#E7E5E4", "--side-text": "#44403C", "--side-strong": "#0D0D0D", "--side-active": "#EEEDEB", "--side-mark": DEFAULT_COLORS.primaryColor,
};
const MENU = ["Dashboard", "Roles", "Candidates", "Interviews"];
const BARS = [["Applied", 100, "--brand-rgb"], ["Review", 60, "--deep-rgb"], ["Selected", 30, "--deep-rgb"]];

/** The workspace in small, in the colours just chosen. Only to look at. */
export default function BrandPreview({ name, logo, primaryColor, secondaryColor }) {
  return (
    <div aria-hidden="true" className="flex select-none overflow-hidden rounded-xl border border-[var(--line)] bg-[#FAFAF9] text-[12px] leading-4" style={{ ...USUAL, ...themeOf({ primaryColor, secondaryColor }).vars }}>
      <div className="w-[38%] max-w-[150px] shrink-0 border-r border-[var(--side-line)] bg-[var(--side)] p-2.5">
        <p className="flex items-center gap-2 pb-2.5 font-semibold text-[var(--side-strong)]">
          <CompanyMark name={name || "Your company"} logo={logo} size={24} className="!rounded-md" />
          <span className="truncate">{name || "Your company"}</span>
        </p>
        {MENU.map((item, i) => (
          <p key={item} className={`relative rounded-md px-2 py-1.5 font-medium ${i ? "text-[var(--side-text)]" : "bg-[var(--side-active)] text-[var(--side-strong)]"}`}>
            {!i && <i className="absolute left-0 top-1/2 h-3 w-0.5 -translate-y-1/2 rounded-full bg-[var(--side-mark)]" />}
            {item}
          </p>
        ))}
      </div>
      <div className="min-w-0 flex-1 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[14px] font-semibold text-ink">Dashboard</span>
          <span className="whitespace-nowrap rounded-md bg-[var(--orange)] px-2 py-1.5 font-medium text-[var(--on-brand)]">Post a role</span>
        </div>
        <div className="mt-3 grid grid-cols-3 rounded-lg border border-[var(--line)] bg-white">
          {BARS.map(([stage, width, color]) => (
            <span key={stage} className="block min-w-0 p-2">
              <span className="block truncate text-stone-600">{stage}</span>
              <span className="mt-2 block h-1 rounded-full bg-stone-100"><i className="block h-full rounded-full" style={{ width: `${width}%`, background: `rgb(var(${color}))` }} /></span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
