import { lazy, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { LazyMotion } from "motion/react";
import PublicNavbar from "@/components/layout/PublicNavbar";
import PublicFooter from "@/components/layout/PublicFooter";
import RoleSearchHero from "@/components/landing/RoleSearchHero";
import RoleStrip from "@/components/landing/RoleStrip";
import SectionSlot from "@/components/landing/SectionSlot";
import CursorDot from "@/components/landing/CursorDot";
import { scrollToSection } from "@/hooks/useSectionNav";
import { startSmoothScroll } from "@/lib/smoothScroll";
import "@/components/landing/landing.css";

const loadFeatures = () => import("@/lib/motionFeatures").then((mod) => mod.default);

// `heights`: the section's real height on a phone (375), tablet (820) and desktop (1440), held while it loads.
const SECTIONS = [
  { key: "film", id: "film", heights: ["923px", "1040px", "260svh"], Section: lazy(() => import("@/components/landing/FilmSection")) },
  { key: "roles", id: "roles", heights: ["952px", "1051px", "1125px"], Section: lazy(() => import("@/components/landing/RoleCarousel")) },
  { key: "platform", id: "platform", heights: ["2914px", "2905px", "2406px"], Section: lazy(() => import("@/components/landing/PlatformTabs")) },
  { key: "report", id: "report", heights: ["2544px", "2104px", "300svh"], Section: lazy(() => import("@/components/landing/ReportAnatomy")) },
  { key: "facts", heights: ["190px", "241px", "193px"], Section: lazy(() => import("@/components/landing/FactStrip")) },
  { key: "how-it-works", id: "how-it-works", heights: ["4310px", "3743px", "460svh"], Section: lazy(() => import("@/components/landing/PipelineSection")) },
  { key: "principles", heights: ["1228px", "1154px", "1116px"], Section: lazy(() => import("@/components/landing/PrinciplesBand")) },
  { key: "disciplines", id: "disciplines", heights: ["1437px", "1830px", "1258px"], Section: lazy(() => import("@/components/landing/DisciplinesWall")) },
  { key: "faq", id: "faq", heights: ["1392px", "1272px", "953px"], Section: lazy(() => import("@/components/landing/FaqSection")) },
  { key: "final", heights: ["954px", "968px", "784px"], Section: lazy(() => import("@/components/landing/FinalCta")) },
];

export default function LandingPage() {
  const { hash } = useLocation();

  useEffect(() => startSmoothScroll(), []);

  // Arriving on /#faq: wait until the sections above it have their real heights, then go straight there.
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    const timer = setInterval(() => {
      if (document.querySelector("[data-section-loading]") && ++tries < 40) return;
      clearInterval(timer);
      scrollToSection(id, "instant");
    }, 80);
    return () => clearInterval(timer);
  }, [hash]);

  return (
    <div className="landing-theme min-h-screen overflow-x-clip bg-[var(--paper)] antialiased selection:bg-brand/25 selection:text-ink">
      <PublicNavbar floating />
      <LazyMotion features={loadFeatures} strict>
        <main>
          <RoleSearchHero />
          <RoleStrip />
          {SECTIONS.map(({ key, id, heights, Section }) => (
            <SectionSlot key={key} id={id} heights={heights}>
              <Section />
            </SectionSlot>
          ))}
        </main>
        <CursorDot />
      </LazyMotion>
      <PublicFooter />
    </div>
  );
}
