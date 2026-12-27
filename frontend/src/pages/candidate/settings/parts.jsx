import { Check } from "lucide-react";
import { Card, CardHeader } from "@/components/app/primitives";

/** One card of a settings section. `saved` changes each time something was stored, and says so for a moment. */
export function Panel({ title, hint, saved = 0, children }) {
  return (
    <Card className="p-5 sm:p-6">
      <CardHeader title={title} subtitle={hint} action={saved > 0 && <span key={saved} role="status" className="animate-saved flex items-center gap-1.5 text-[13px] font-medium text-emerald-700"><Check size={16} aria-hidden /> Saved</span>} />
      <div className="mt-5">{children}</div>
    </Card>
  );
}
