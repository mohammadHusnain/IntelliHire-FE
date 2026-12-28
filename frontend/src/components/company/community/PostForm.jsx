import { useState } from "react";
import { DateField, Drawer, FormField, Segmented, Select } from "@/components/app/primitives";
import { communitiesApi } from "@/api/communitiesApi";
import { useOpenJobs } from "@/hooks/useOpenJobs";
import { LIMITS, POST_KINDS, postBody, postError } from "@/lib/communityMap";
import { toast } from "@/store/toastStore";
import { SaveButton } from "./parts";

const FIELD_OF = { apply_url: "applyUrl", closes_at: "closesAt" };
const blank = { kind: "job", title: "", body: "", jobId: "", applyUrl: "", closesAt: "", notifyMembers: false };
const from = (post) => ({ kind: post.kind, title: post.title, body: post.body, jobId: post.jobId || "", applyUrl: post.applyUrl, closesAt: post.closesAt ? new Date(post.closesAt).toISOString().slice(0, 10) : "", notifyMembers: undefined });

/** A new post, or an edit of `post` (PATCH: members are not notified again). */
export default function PostForm({ community, post = null, onClose, onSaved }) {
  const { jobs } = useOpenJobs();
  const [form, setForm] = useState(() => (post ? from(post) : blank));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError(null);
  };
  const props = (key) => ({ id: `post-${key}`, value: form[key], onChange: (e) => set(key, e.target.value), className: "field" });
  const field = (key, errorKey = key) => ({ htmlFor: `post-${key}`, error: error?.field === errorKey ? error.message : "" });

  const save = async (event) => {
    event.preventDefault();
    const problem = postError(form);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      if (post) {
        await communitiesApi.updatePost(community.id, post.id, postBody(form));
        toast({ title: "Post updated", message: "Members see the new version. Nobody is notified again." });
      } else {
        await communitiesApi.createPost(community.id, postBody(form));
        toast({ title: "Posted", message: form.notifyMembers ? "Members are being notified in batches." : "Only members of this community can see it." });
      }
      onSaved();
    } catch (refusal) {
      const name = ["kind", "title", "body", "job", "apply_url", "closes_at"].find((key) => refusal.field?.(key));
      setError({ field: FIELD_OF[name] || name || "", message: name ? refusal.field(name) : refusal.message });
      setBusy(false);
    }
  };

  return (
    <Drawer
      title={post ? "Edit post" : "New post"}
      subtitle={`Visible only to members of ${community.name}`}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <SaveButton busy={busy} form="post-form">{post ? "Save changes" : "Post"}</SaveButton>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        </div>
      }
    >
      <form id="post-form" onSubmit={save} noValidate className="space-y-5">
        <FormField label="What is this" error={error?.field === "kind" ? error.message : ""}>
          <Segmented ariaLabel="Post kind" className="w-full [&_button]:!px-0 [&_button]:!text-[12px] sm:[&_button]:!text-[13px]" value={form.kind} onChange={(value) => set("kind", value)} options={POST_KINDS} />
        </FormField>
        <FormField label="Title" {...field("title")}><input {...props("title")} maxLength={LIMITS.postTitle} /></FormField>
        <FormField label="Body" {...field("body")}><textarea {...props("body")} rows={6} maxLength={LIMITS.postBody} className="field !h-auto py-3" /></FormField>
        <FormField label="Link one of your published roles (optional)" {...field("jobId", "job")}>
          <Select id="post-jobId" value={form.jobId} onChange={(value) => set("jobId", value)} options={[{ value: "", label: "No role" }, ...jobs.map((job) => ({ value: job.id, label: job.title }))]} searchLabel="Search roles" />
        </FormField>
        <FormField label="Or an external link (optional)" {...field("applyUrl")}><input {...props("applyUrl")} maxLength={LIMITS.applyUrl} placeholder="https://" /></FormField>
        <FormField label="Closes on (optional)" {...field("closesAt")}><DateField future id="post-closesAt" value={form.closesAt} onChange={(value) => set("closesAt", value)} /></FormField>
        {!post && (
          <label className="flex items-start gap-3 text-[14px] leading-6 text-ink">
            <input type="checkbox" checked={form.notifyMembers} onChange={(e) => set("notifyMembers", e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" /> Notify every member, in the app and by email, sent in batches of 50.
          </label>
        )}
        {error && !error.field && <p role="alert" className="text-[13px] text-red-700">{error.message}</p>}
      </form>
    </Drawer>
  );
}
