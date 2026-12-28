import { useRef } from "react";
import { FileText, Upload, X } from "lucide-react";

const size = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** A file of an application, by click or by drop. The browser's own input lies over the box, so its label, the keyboard and a dropped file work as usual. */
export default function FileField({ id, file, onChange, accept, disabled, invalid }) {
  const input = useRef(null);
  const Icon = file ? FileText : Upload;
  const remove = () => {
    input.current.value = "";
    onChange(null);
    input.current.focus();
  };
  return (
    <div className="relative">
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-invalid={invalid ? "true" : undefined}
        onChange={(e) => e.target.files?.[0] && onChange(e.target.files[0])}
        className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <div className={`flex min-h-[56px] items-center gap-3 rounded-xl border bg-white px-4 py-2.5 text-[14px] transition-colors peer-focus-visible:border-[#0D0D0D] peer-focus-visible:shadow-[0_0_0_1px_#0D0D0D] peer-enabled:peer-hover:bg-stone-50 peer-disabled:bg-stone-50 ${file ? "" : "border-dashed"} ${invalid ? "border-red-600" : "border-stone-300"}`}>
        <Icon size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-stone-500" />
        {file ? (
          <span className="min-w-0 flex-1 pr-10">
            <span className="block truncate font-medium text-ink">{file.name}</span>
            <span className="block text-[13px] leading-5 text-stone-500">{size(file.size)}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 text-stone-600"><span className="font-medium text-ink">Choose a file</span> or drop it here</span>
        )}
      </div>
      {file && !disabled && (
        <button type="button" onClick={remove} aria-label={`Remove ${file.name}`} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}
