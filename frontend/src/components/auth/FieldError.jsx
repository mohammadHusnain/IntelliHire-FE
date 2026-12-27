import { CircleAlert } from "lucide-react";

/** What is wrong with a field that is not an AuthField, said below it. */
export default function FieldError({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="field-note mt-2 flex items-start gap-1.5 text-red-700">
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      {children}
    </p>
  );
}
