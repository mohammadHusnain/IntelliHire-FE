import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { LazyMotion } from "motion/react";
import PublicNavbar from "@/components/layout/PublicNavbar";
import PublicFooter from "@/components/layout/PublicFooter";
import RoleSearchHero from "@/components/landing/RoleSearchHero";
import RoleStrip from "@/components/landing/RoleStrip";
import SectionSlot from "@/components/landing/SectionSlot";
import CursorDot from "@/components/landing/CursorDot";
import { scrollToSection } from "@/hooks/useSectionNav";
import { whenIdle } from "@/lib/idle";
import { hurryTurns } from "@/lib/turns";
import "@/components/landing/landing.css";

const loadFeatures = () => import("@/lib/motionFeatures").then((mod) => mod.default);
// A section starts with its motion ready: features arriving later would make everything on the page draw again.
const section = (load) => () => Promise.all([load(), loadFeatures()]).then(([mod]) => mod);

// `heights`: the section's real height on a phone (375), tablet (820) and desktop (1440), held while it loads.
const SECTIONS = [
  { key: "film", id: "film", heights: ["922px", "1083px", "260svh"], load: section(() => import("@/components/landing/FilmSection")) },
  { key: "roles", id: "roles", heights: ["951px", "1050px", "1125px"], load: section(() => import("@/components/landing/RoleCarousel")) },
  { key: "integrations", id: "integrations", heights: ["1757px", "1832px", "1276px"], load: section(() => import("@/components/landing/ConnectSection")) },
  { key: "platform", id: "platform", heights: ["3398px", "3349px", "2190px"], load: section(() => import("@/components/landing/PlatformTabs")) },
  { key: "report", id: "report", heights: ["2385px", "2162px", "1608px"], load: section(() => import("@/components/landing/ReportAnatomy")) },
  { key: "call", heights: ["1385px", "1366px", "1151px"], load: section(() => import("@/components/landing/CallSection")) },
  { key: "how-it-works", id: "how-it-works", heights: ["3506px", "2705px", "1434px"], load: section(() => import("@/components/landing/PipelineSection")) },
  { key: "principles", heights: ["2160px", "1868px", "1127px"], load: section(() => import("@/components/landing/PrinciplesBand")) },
  { key: "disciplines", id: "disciplines", heights: ["1437px", "1673px", "1259px"], load: section(() => import("@/components/landing/DisciplinesWall")) },
  { key: "faq", id: "faq", heights: ["1392px", "1272px", "953px"], load: section(() => import("@/components/landing/FaqSection")) },
  { key: "final", spills: true, heights: ["953px", "968px", "784px"], load: section(() => import("@/components/landing/FinalCta")) },
];

export default function LandingPage() {
  const { hash } = useLocation();

  // The files come in the background once the hero is there. Building the sections waits for its turn (SectionSlot).
  useEffect(() => whenIdle(() => SECTIONS.forEach(({ load }) => load().catch(() => {}))), []);

  // Arriving on /#faq: wait until the sections above it have their real heights, then go straight there.
  useEffect(() => {
    if (!hash) return;
    hurryTurns();
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    const timer = setInterval(() => {
      if (document.querySelector("[data-section-loading]") && ++tries < 80) return;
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
          {SECTIONS.map(({ key, ...slot }) => <SectionSlot key={key} {...slot} />)}
        </main>
        <CursorDot />
      </LazyMotion>
      <PublicFooter />
    </div>
  );
}
