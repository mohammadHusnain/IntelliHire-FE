import { Link } from "react-router-dom";
import BrandLogo from "@/components/shared/BrandLogo";
import VoiceHills from "@/components/landing/VoiceHills";
import useSectionNav from "@/hooks/useSectionNav";

// `section` links go to a part of this page; the others open another one.
const COLUMNS = [
  {
    title: "Product",
    links: [
      { section: "for-candidates", label: "For candidates" },
      { section: "for-companies", label: "For companies" },
      { section: "how-it-works", label: "How it works" },
      { section: "report", label: "Sample report" },
    ],
  },
  {
    title: "Get started",
    links: [
      { to: "/register?role=individual", label: "Practice interviews" },
      { to: "/register?role=company", label: "Hire with IntelliHire" },
      { to: "/login", label: "Log in" },
    ],
  },
  {
    title: "Learn",
    links: [
      { section: "disciplines", label: "Roles covered" },
      { section: "faq", label: "FAQ" },
    ],
  },
];

export default function PublicFooter() {
  const goTo = useSectionNav();

  return (
    <footer>
      <div className="lp-container grid gap-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col items-start">
          <BrandLogo />
          <p className="mt-5 max-w-[24rem] text-[17px] leading-[1.5]">
            AI-assisted interviews and hiring. Candidates practise until they are ready; companies screen faster and still make every final decision themselves.
          </p>
          <p className="mt-8 text-[15px] text-[var(--grey-500)] lg:mt-auto lg:pt-8">© {new Date().getFullYear()} IntelliHire. All rights reserved.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 lg:gap-x-16">
          {COLUMNS.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <p className="text-[15px] text-[var(--grey-500)]">{title}</p>
              <ul className="mt-3">
                {links.map(({ section, to, label }) => (
                  <li key={label}>
                    <Link
                      to={to ?? `/#${section}`}
                      onClick={section && ((e) => { e.preventDefault(); goTo(section); })}
                      className="lp-foot-link"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <VoiceHills />
    </footer>
  );
}
