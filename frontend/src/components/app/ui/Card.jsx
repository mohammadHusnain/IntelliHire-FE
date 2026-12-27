export function Card({ as: Tag = "section", className = "", interactive = false, children, ...rest }) {
  return <Tag className={`surface ${interactive ? "surface-hover" : ""} ${className}`} {...rest}>{children}</Tag>;
}

export function CardHeader({ title, subtitle, action, className = "" }) {
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-6 text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] leading-5 text-stone-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
