import { Loader2, Send } from "lucide-react";
import { InlineError } from "@/components/community/communityParts";
import { MentionChips, MentionPicker } from "./MentionPicker";

/** One line to write in, under a chat or a list of comments. `name` is what is written ("Message", "Comment"); `replyTo` is a person's name. */
export default function WriteBar({ name, label, placeholder, max, text, onText, onSubmit, busy, replyTo, onCancelReply, mentions, onMentions, problem, enterSends = false }) {
  const onKeyDown = (e) => {
    if (!enterSends || e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    e.currentTarget.form.requestSubmit();
  };
  return (
    <form onSubmit={onSubmit} aria-label={label} className="space-y-2">
      {replyTo && (
        <p className="flex items-center gap-2 text-[13px] text-stone-500">
          Replying to <strong className="font-medium text-ink">{replyTo}</strong>
          <button type="button" onClick={onCancelReply} className="quiet-link !text-[13px]">Cancel</button>
        </p>
      )}
      <MentionChips value={mentions} onChange={onMentions} />
      <div className="flex items-end gap-1">
        <MentionPicker value={mentions} onChange={onMentions} small />
        <textarea value={text} onChange={(e) => onText(e.target.value)} onKeyDown={onKeyDown} rows={1} maxLength={max} aria-label={name} placeholder={placeholder} className="field mr-1 !h-auto min-h-[var(--btn-h)] flex-1 resize-none py-2" />
        <button type="submit" disabled={busy || !text.trim()} aria-label={`Send ${name.toLowerCase()}`} className="btn-primary w-[var(--btn-h)] shrink-0 !px-0">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>
      {problem && <InlineError message={problem} />}
    </form>
  );
}
