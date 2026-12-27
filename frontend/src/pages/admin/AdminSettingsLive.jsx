// Platform settings (Module 13 §13.2): the platform announcement, AI models and limits, and prompt versions.
// API keys live in the environment and never pass through this screen.
import { useState } from "react";
import { SettingsLayout } from "@/components/app/SettingsLayout";
import Announcement from "./settings/Announcement";
import Models from "./settings/Models";
import Prompts from "./settings/Prompts";

const SECTIONS = [
  { id: "announcement", label: "Announcement", Section: Announcement },
  { id: "models", label: "Models and limits", Section: Models },
  { id: "prompts", label: "Prompts", Section: Prompts },
];

export default function AdminSettingsLive() {
  const [open, setOpen] = useState("announcement");
  const { Section } = SECTIONS.find((s) => s.id === open);
  return (
    <SettingsLayout subtitle="The message people see, and the AI behind screening, interviews and evaluation." sections={SECTIONS} open={open} onOpen={setOpen}>
      <Section />
    </SettingsLayout>
  );
}
