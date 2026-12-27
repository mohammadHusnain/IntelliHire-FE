import { CircleCheck } from "lucide-react";
import { Drawer, FactList, Notice } from "@/components/app/primitives";
import { Section } from "@/components/admin/platformParts";
import { ago, healthChecks, healthProblems, percentText } from "@/lib/platformMap";

/** All is well, in one sentence that opens the details. When something fails, HealthProblems takes its place. */
export function HealthButton({ health, onOpen }) {
  if (healthProblems(health).length) return null;
  return <button type="button" onClick={onOpen} className="btn-secondary"><CircleCheck size={16} aria-hidden className="text-emerald-700" /> All systems working</button>;
}

/** What fails shows itself on the page, without a click. */
export function HealthProblems({ health, onOpen }) {
  const problems = healthProblems(health);
  if (!problems.length) return null;
  return (
    <Notice tone="danger" title={problems.length === 1 ? "One part of the system needs a look" : `${problems.length} parts of the system need a look`} action={<button type="button" onClick={onOpen} className="btn-secondary">See details</button>}>
      {problems.map((line) => <span key={line} className="block">{line}</span>)}
    </Notice>
  );
}

/** Everything the server says about itself: one check each, the worker, its resources, email, AI and the last backup. */
export function HealthDrawer({ health: h, onClose }) {
  const { resources = {}, email = {}, ai_last_hour: ai = {}, backup = {} } = h;
  return (
    <Drawer title="System health" subtitle="One check of each part" onClose={onClose}>
      <div className="space-y-6">
        <Section title="Parts">
          <FactList items={healthChecks(h).map((check) => [check.name, <span key={check.name} className={check.ok ? "" : "text-red-700"}>{check.text}</span>])} />
        </Section>
        <Section title="Server">
          <FactList items={[["Processor", percentText(resources.cpu_percent)], ["Memory", percentText(resources.memory_percent)], ["Disk", percentText(resources.disk_percent)]]} />
          {resources.cpu_percent == null && <p className="mt-2 text-[13px] leading-5 text-stone-500">The server could not read its own resource usage.</p>}
        </Section>
        <Section title="Services">
          <FactList
            items={[
              ["Email", `${email.queued ?? 0} waiting, ${email.failed ?? 0} failed`],
              ["AI, last hour", `${ai.calls ?? 0} calls, ${ai.failures ?? 0} failed`],
              ["Last AI answer", ai.last_successful_at ? ago(ai.last_successful_at) : "None recorded"],
              ["Last backup", backup.last_successful_at ? ago(backup.last_successful_at) : "None recorded"],
            ]}
          />
          {backup.warning && <p className="mt-2 text-[13px] leading-5 text-red-700">{backup.warning}</p>}
        </Section>
      </div>
    </Drawer>
  );
}
