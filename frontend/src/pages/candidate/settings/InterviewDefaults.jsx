// Demo build only: the real practice interview is set up from its own short form every time.
import { Minus, Plus } from "lucide-react";
import { Choice, FormField, SettingList, SettingRow } from "@/components/app/primitives";
import { speechRecognitionSupported } from "@/hooks/useSpeechRecognition";
import { DIFFICULTIES, INTERVIEW_TYPES, LENGTHS } from "@/lib/interview/questionBank";
import { useCandidateRecord } from "@/store/candidateStore";
import { Panel } from "@/components/app/SettingsLayout";

const step = "icon-btn flex h-[var(--btn-h)] w-[var(--btn-h)] items-center justify-center rounded-xl border border-[#D6D3D1] text-ink disabled:opacity-40";

export default function InterviewDefaults({ saved, save }) {
  const { prefs } = useCandidateRecord();
  const iv = prefs.interview;
  const goal = prefs.weeklyGoal;
  return (
    <Panel title="Interview defaults" hint="Pre-filled every time you start an interview." saved={saved}>
      <div className="space-y-6">
        <FormField label="Interview type"><Choice label="Default interview type" value={iv.type} onChange={(v) => save("interview", { type: v })} options={INTERVIEW_TYPES.map((t) => ({ value: t.id, label: t.title }))} /></FormField>
        <FormField label="Difficulty"><Choice label="Default difficulty" value={iv.difficulty} onChange={(v) => save("interview", { difficulty: v })} options={DIFFICULTIES.map((d) => ({ value: d.id, label: d.label }))} /></FormField>
        <FormField label="Length"><Choice label="Default length" value={iv.length} onChange={(v) => save("interview", { length: v })} options={LENGTHS.map((l) => ({ value: l.id, label: `${l.id} questions` }))} /></FormField>
        <FormField label="Weekly goal">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => save("weeklyGoal", Math.max(1, goal - 1))} disabled={goal <= 1} aria-label="Decrease weekly goal" className={step}><Minus size={16} /></button>
            <span className="min-w-[120px] text-center text-[14px] font-medium tabular-nums text-ink">{goal} interview{goal > 1 ? "s" : ""} a week</span>
            <button type="button" onClick={() => save("weeklyGoal", Math.min(7, goal + 1))} disabled={goal >= 7} aria-label="Increase weekly goal" className={step}><Plus size={16} /></button>
          </div>
        </FormField>
        <SettingList>
          <SettingRow title="Read questions aloud" description="The interviewer speaks each question." checked={iv.readAloud} onChange={(v) => save("interview", { readAloud: v })} />
          <SettingRow
            title="Live transcription"
            description={speechRecognitionSupported ? "Transcribe spoken answers as you talk." : "Not supported in this browser. Use Chrome or Edge."}
            checked={iv.autoTranscribe && speechRecognitionSupported}
            disabled={!speechRecognitionSupported}
            onChange={(v) => save("interview", { autoTranscribe: v })}
          />
        </SettingList>
      </div>
    </Panel>
  );
}
