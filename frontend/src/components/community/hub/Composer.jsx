// Writing a post: the kinds a person may use, what each needs, an optional image, a link, and who to mention.
import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { Card, DateField, FilterPills } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { POST_KINDS, hubErrorText, imageError, isOfficialKind } from "@/lib/communityHub";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { MentionChips, MentionPicker } from "./MentionPicker";

const EMPTY = { title: "", body: "", linkUrl: "", applyUrl: "", closesAt: "", notifyMembers: false };

export default function Composer({ onPosted }) {
  const { communityId, me, canWrite } = useHub();
  const kinds = me.postKinds;
  const [kind, setKind] = useState(kinds[0] || "text");
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [mentions, setMentions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef(null);
  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value })); setError(""); };
  const official = isOfficialKind(kind);
  const meta = POST_KINDS[kind];
  const needsTitle = official || kind === "question" || kind === "resource";

  const pick = (e) => {
    const file = e.target.files?.[0] || null;
    const problem = imageError(file);
    if (problem) {
      setError(problem);
      e.target.value = "";
      return;
    }
    setImage(file);
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const post = await communityHubApi.createPost(communityId, {
        kind, title: form.title.trim(), body: form.body.trim(), linkUrl: kind === "resource" ? form.linkUrl.trim() : "", image: kind === "image" ? image : null,
        mentions: mentions.map((m) => m.id),
        ...(official ? { applyUrl: form.applyUrl.trim(), closesAt: form.closesAt ? new Date(form.closesAt).toISOString() : null, notifyMembers: form.notifyMembers } : {}),
      });
      setForm(EMPTY);
      setImage(null);
      setMentions([]);
      if (fileInput.current) fileInput.current.value = "";
      toast({ title: official ? "Posted for the community" : "Posted" });
      onPosted(post);
    } catch (problem) {
      const fields = ["title", "body", "linkUrl", "link_url", "image", "mentions"].map((k) => problem.field?.(k)).filter(Boolean);
      setError(fields[0] || hubErrorText(problem));
    } finally {
      setBusy(false);
    }
  };

  if (!canWrite) return null; // the page says why

  return (
    <Card className="p-4 sm:p-5">
      <form onSubmit={submit} className="space-y-3" aria-label="Write a post">
        <FilterPills label="Kind of post" value={kind} onChange={(k) => { setKind(k); setError(""); }} options={kinds.map((k) => ({ value: k, label: POST_KINDS[k]?.label || k }))} />
        {meta?.hint && kind !== "text" && <p className="text-[13px] leading-5 text-stone-500">{meta.hint}</p>}
        {(needsTitle || kind === "image") && (
          <input value={form.title} onChange={set("title")} maxLength={200} aria-label="Title" placeholder={needsTitle ? "Title" : "Title (optional)"} className="field" />
        )}
        <textarea value={form.body} onChange={set("body")} rows={official ? 5 : 2} maxLength={5000} aria-label="Text" placeholder={kind === "question" ? "Add details (optional)" : kind === "text" ? meta.hint : "Write something"} className="field !h-auto min-h-[64px] py-2.5" />
        {kind === "resource" && <input value={form.linkUrl} onChange={set("linkUrl")} maxLength={500} aria-label="Link" placeholder="https://" className="field" />}
        {kind === "image" && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-secondary cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
              <ImagePlus size={16} aria-hidden /> {image ? "Change image" : "Choose image"}
              <input ref={fileInput} type="file" accept="image/png,image/jpeg" onChange={pick} className="sr-only" aria-label="Image" />
            </label>
            {image && <span className="min-w-0 truncate text-[13px] text-stone-600">{image.name}</span>}
          </div>
        )}
        {official && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-medium text-ink">
              How to apply (link)
              <input value={form.applyUrl} onChange={set("applyUrl")} maxLength={500} placeholder="https://" className="field mt-2 font-normal" />
            </label>
            <label className="block text-[13px] font-medium text-ink">
              Closes on (optional)
              <DateField time future value={form.closesAt} onChange={(closesAt) => { setForm((f) => ({ ...f, closesAt })); setError(""); }} className="mt-2 font-normal" />
            </label>
            <label className="flex min-h-[32px] items-center gap-2 text-[14px] text-ink sm:col-span-2">
              <input type="checkbox" checked={form.notifyMembers} onChange={set("notifyMembers")} className="h-4 w-4 accent-ink" /> Tell every member about this post
            </label>
          </div>
        )}
        <MentionChips value={mentions} onChange={setMentions} />
        {error && <InlineError message={error} />}
        <div className="flex items-center justify-between gap-2">
          <MentionPicker value={mentions} onChange={setMentions} />
          <button type="submit" disabled={busy} className="btn-primary min-w-[88px]">{busy && <Loader2 size={16} className="animate-spin" />} Post</button>
        </div>
      </form>
    </Card>
  );
}
