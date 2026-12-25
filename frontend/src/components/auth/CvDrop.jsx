import { useRef, useState } from "react";
import { FileText, Upload, X } from "lucide-react";
import FieldError from "./FieldError";

/** Takes the CV by click or by drop, and shows the one that was chosen. */
export default function CvDrop({ name, size, onFile, onRemove, error }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <div data-invalid={Boolean(error)}>
      <p className="auth-label mb-2">CV</p>
      {name ? (
        <div className="flex items-center gap-4 rounded-xl border border-[var(--line-strong)] bg-white py-3 pl-4 pr-2">
          <FileText size={24} strokeWidth={1.5} aria-hidden className="shrink-0 text-[var(--orange)]" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-ink">{name}</p>
            <p className="text-[14px]">{Math.max(1, Math.round(size / 1024))} KB, sent when you create the account</p>
          </div>
          <button type="button" onClick={onRemove} aria-label="Remove CV" className="icon-btn flex shrink-0 items-center justify-center rounded-full">
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}
          data-over={over}
          className={`auth-drop ${error ? "!border-red-600" : ""}`}
        >
          <Upload size={24} strokeWidth={1.5} aria-hidden />
          <span className="font-medium text-ink">{over ? "Drop to add it" : "Drop your CV here, or browse"}</span>
          <span className="text-[14px]">PDF or DOCX, up to 5 MB</span>
        </button>
      )}
      <input ref={input} type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />
      <FieldError>{error}</FieldError>
    </div>
  );
}
