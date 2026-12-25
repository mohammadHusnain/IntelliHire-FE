// Writing a post: the kinds a person may use, what each needs, an optional image, a link, and who to mention.
import { useRef, useState } from "react";
import { AtSign, ImagePlus, Loader2, Send, X } from "lucide-react";
import { Card } from "@/components/app/primitives";
import { InlineError } from "@/components/community/communityParts";
import { communityHubApi } from "@/api/communityHubApi";
import { POST_KINDS, hubErrorText, imageError, isOfficialKind } from "@/lib/communityHub";
import { toast } from "@/store/toastStore";
import { useHub } from "./HubContext";
import { PersonAvatar } from "./parts";

const EMPTY = { title: "", body: "", linkUrl: "", applyUrl: "", closesAt: "", notifyMembers: false };

/** Who a post can mention: people of this community, found by name. Returns `[{id, fullName}]` through `onChange`. */
export function MentionPicker({ value, onChange }) {
  const { communityId, me } = useHub();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const max = me.limits?.mentions ?? 10;

  const search = (text) => {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setBusy(true);
      try {
        setRows((await communityHubApi.members(communityId, { q: text, pageSize: 8 })).results);
      } catch {
        setRows([]);
      } finally {
        setBusy(false);
      }
    }, 250);
  };
  const toggle = () => {
    if (!open && rows.length === 0) search("");
    setOpen((v) => !v);
  };
  const add = (person) => {
    if (value.some((p) => p.id === person.id) || value.length >= max) return;
    onChange([...value, { id: person.id, fullName: person.fullName }]);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={toggle} aria-expanded={open} className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] px-3 text-[12.5px] font-semibold text-stone-600 hover:bg-stone-50">
          <AtSign size={14} /> Mention people
        </button>
        {value.map((p) => (
          <span key={p.id} className="flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[12px] font-semibold text-brand">
            @{p.fullName}
            <button type="button" aria-label={`Remove mention of ${p.fullName}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))}><X size={12} /></button>
          </span>
        ))}
      </div>
      {open && (
        <div className="rounded-xl border border-[var(--line)] bg-white p-2">
          <input value={query} onChange={(e) => search(e.target.value)} placeholder="Search members by name" aria-label="Search members to mention" className="field !h-9" />
          <ul className="mt-2 max-h-40 overflow-y-auto">
            {busy && <li className="px-2 py-1.5 text-[12px] text-stone-400">Searching…</li>}
            {!busy && rows.length === 0 && <li className="px-2 py-1.5 text-[12px] text-stone-400">Nobody found.</li>}
            {rows.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => add(p)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-stone-50">
                  <PersonAvatar person={p} size={24} /> <span className="truncate">{p.fullName}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Composer({ onPosted }) {
  const { communityId, me, canWrite, writeNotice } = useHub();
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

  if (!canWrite) {
    return <Card className="p-4 text-[13px] text-stone-600">{writeNotice}</Card>;
  }

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="space-y-3" aria-label="Write a post">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kind of post">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => { setKind(k); setError(""); }}
              className={`h-8 rounded-full border px-3 text-[12.5px] font-semibold ${kind === k ? "border-ink bg-ink text-white" : "border-[var(--line)] text-stone-600 hover:bg-stone-50"}`}
            >
              {POST_KINDS[k]?.label || k}
            </button>
          ))}
        </div>
        {meta?.hint && <p className="text-[12px] text-stone-500">{meta.hint}</p>}
        {(needsTitle || kind === "image") && (
          <input value={form.title} onChange={set("title")} maxLength={200} aria-label="Title" placeholder={needsTitle ? "Title" : "Title (optional)"} className="field" />
        )}
        <textarea value={form.body} onChange={set("body")} rows={official ? 5 : 3} maxLength={5000} aria-label="Text" placeholder={kind === "question" ? "Add details (optional)" : "Write something…"} className="field !h-auto py-2.5" />
        {kind === "resource" && <input value={form.linkUrl} onChange={set("linkUrl")} maxLength={500} aria-label="Link" placeholder="https://…" className="field" />}
        {kind === "image" && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-secondary !h-9 cursor-pointer text-[12.5px]">
              <ImagePlus size={15} /> {image ? "Change image" : "Choose image"}
              <input ref={fileInput} type="file" accept="image/png,image/jpeg" onChange={pick} className="sr-only" aria-label="Image" />
            </label>
            {image && <span className="text-[12.5px] text-stone-600">{image.name}</span>}
          </div>
        )}
        {official && (
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={form.applyUrl} onChange={set("applyUrl")} maxLength={500} aria-label="How to apply (link)" placeholder="How to apply: https://…" className="field" />
            <label className="block text-[12px] font-semibold text-stone-600">
              Closes on (optional)
              <input type="datetime-local" value={form.closesAt} onChange={set("closesAt")} className="field mt-1" />
            </label>
            <label className="flex items-center gap-2 text-[12.5px] text-stone-700 sm:col-span-2">
              <input type="checkbox" checked={form.notifyMembers} onChange={set("notifyMembers")} /> Tell every member about this post
            </label>
          </div>
        )}
        <MentionPicker value={mentions} onChange={setMentions} />
        {error && <InlineError message={error} />}
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="btn-primary !h-9 text-[13px] disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Post
          </button>
        </div>
      </form>
    </Card>
  );
}
