import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloudUpload, FileText, X } from "lucide-react";
import { FormSection } from "@/components/app/primitives";
import { profileApi } from "@/api/profileApi";
import { USE_MOCK_API } from "@/config/env";
import { formatDate } from "@/lib/candidateStats";
import { saveBlob } from "@/lib/download";
import { toast } from "@/store/toastStore";

const CV_EXTENSION_RX = /\.(pdf|docx)$/i;

function CvPreview({ url, name, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={`Preview of ${name}`}>
      <button type="button" aria-label="Close" onClick={onClose} className="animate-backdrop-in absolute inset-0 bg-ink/50" />
      <div className="animate-modal-in relative flex h-[min(90dvh,900px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] py-2 pl-5 pr-2">
          <p className="min-w-0 truncate text-[14px] font-semibold text-ink">{name}</p>
          <button type="button" onClick={onClose} aria-label="Close preview" className="icon-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <iframe title={name} src={url} className="flex-1 bg-stone-100" />
      </div>
    </div>,
    document.body,
  );
}

/** The CV: upload, replace, look at. It is saved the moment it is chosen, apart from the rest of the form. */
export default function CvCard({ id, profile, user, updateProfile }) {
  const [progress, setProgress] = useState(null); // null when no upload is running
  const [url, setUrl] = useState(null);
  const [preview, setPreview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const abort = useRef(null);
  const fileRef = useRef(null);
  const cv = profile.cv;

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  const upload = async (file) => {
    if (!file || progress !== null) return;
    if (!CV_EXTENSION_RX.test(file.name)) return toast({ type: "error", title: "Unsupported file", message: "Upload your CV as a PDF or DOCX file." });
    if (file.size > 5 * 1024 * 1024) return toast({ type: "error", title: "File too large", message: "Your CV must be under 5 MB." });
    if (USE_MOCK_API) {
      setUrl(file.type === "application/pdf" ? URL.createObjectURL(file) : null);
      updateProfile({ cv: { name: file.name, size: file.size, uploadedAt: Date.now() } });
      toast({ title: "CV uploaded", message: `${file.name} will be used to personalise your questions.` });
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    try {
      const next = await profileApi.uploadResume(file, user, { onProgress: setProgress, signal: controller.signal });
      setUrl(/\.pdf$/i.test(file.name) ? URL.createObjectURL(file) : null);
      updateProfile({ cv: next.cv });
      toast({ title: "CV uploaded", message: `${file.name} will be used to personalise your questions.` });
    } catch (error) {
      if (error.code === "aborted") toast({ type: "info", title: "Upload cancelled", message: "Your previous CV was kept." });
      else toast({ type: "error", title: "CV not uploaded", message: error.fieldErrors?.resume?.[0] || error.message });
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  // The CV is private: it is fetched with the login token, then shown (PDF) or saved (DOCX).
  const open = async () => {
    if (url) return setPreview(true);
    try {
      const { blob, filename } = await profileApi.downloadResume();
      if (blob.type === "application/pdf" || /\.pdf$/i.test(filename || cv?.name || "")) {
        setUrl(URL.createObjectURL(blob));
        setPreview(true);
      } else saveBlob(blob, filename || cv?.name || "cv");
    } catch (error) {
      toast({ type: "error", title: "Couldn't open the CV", message: error.message });
    }
  };

  const remove = () => {
    updateProfile({ cv: null });
    setUrl(null);
    setConfirming(false);
    toast({ type: "info", title: "CV removed", message: "Questions will no longer be matched to a CV." });
  };

  return (
    <div id={id} className="scroll-mt-24">
      <FormSection title="CV" hint="Interview questions follow it. PDF or DOCX, up to 5 MB.">
        {progress !== null && (
          <div role="status">
            <div className="h-1 overflow-hidden rounded-full bg-stone-200">
              <div className="h-1 w-full origin-left bg-ink transition-transform" style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-[14px] text-stone-600">
              <span className="tabular-nums">Uploading, {progress}%</span>
              <button type="button" onClick={() => abort.current?.abort()} className="btn-ghost">Cancel</button>
            </div>
          </div>
        )}
        {cv ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[var(--line)] px-4 py-3">
            <FileText size={20} aria-hidden className="shrink-0 text-stone-500" />
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-[14px] font-medium leading-5 text-ink">{cv.name}</p>
              <p className="text-[13px] leading-5 text-stone-500">{[cv.size && `${Math.max(1, Math.round(cv.size / 1024))} KB`, cv.uploadedAt ? `uploaded ${formatDate(cv.uploadedAt)}` : "stored privately"].filter(Boolean).join(", ")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={USE_MOCK_API ? () => setPreview(true) : open} disabled={USE_MOCK_API && !url} title={USE_MOCK_API && !url ? "Preview is available for PDFs uploaded in this session" : "Open your CV"} className="btn-secondary">View</button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={progress !== null} className="btn-secondary">Replace</button>
              {USE_MOCK_API && <button type="button" onClick={() => setConfirming(true)} className="btn-ghost">Remove</button>}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => progress === null && fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files[0]); }}
            className={`flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed px-5 py-8 text-center transition-colors ${dragging ? "border-ink bg-stone-100" : "border-[#A8A29E] hover:border-ink hover:bg-stone-50"}`}
          >
            <CloudUpload size={20} aria-hidden className="mb-1 text-stone-500" />
            <span className="text-[14px] font-medium text-ink">{dragging ? "Drop to upload" : "Upload your CV"}</span>
            <span className="text-[13px] text-stone-500">Choose a file, or drop it here</span>
          </button>
        )}
        {confirming && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="min-w-0 flex-1 basis-48 text-[14px] text-red-800">Remove your CV? Interviews will stop matching it.</p>
            <button type="button" onClick={() => setConfirming(false)} className="btn-secondary">Keep</button>
            <button type="button" onClick={remove} className="btn-danger">Remove</button>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".pdf,.docx" aria-label="CV file" className="hidden" onChange={(e) => { upload(e.target.files[0]); e.target.value = ""; }} />
      </FormSection>
      {preview && url && <CvPreview url={url} name={cv?.name} onClose={() => setPreview(false)} />}
    </div>
  );
}
