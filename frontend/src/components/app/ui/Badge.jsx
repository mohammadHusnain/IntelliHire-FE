const TONES = {
  neutral: "bg-stone-100 text-stone-600",
  brand: "bg-brand-soft text-brand",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-700",
  dark: "bg-ink text-white",
};

export function Badge({ tone = "neutral", children, className = "" }) {
  return <span className={`tag ${TONES[tone]} ${className}`}>{children}</span>;
}
