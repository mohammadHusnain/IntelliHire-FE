/** Everything that was filled in, by step. `onEdit` opens a step again. */
export default function ReviewList({ sections, onEdit }) {
  return (
    <div className="border-t border-[var(--line-strong)]">
      {sections.map(({ title, step, rows }) => (
        <section key={title} className="border-b border-[var(--line-strong)] py-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[20px] font-medium tracking-[-0.015em] text-ink">{title}</h2>
            <button type="button" onClick={() => onEdit(step)} className="link-brand text-[15px]">Edit<span className="sr-only"> {title}</span></button>
          </div>
          <dl className="mt-3 space-y-2 text-[15px]">
            {rows.map(([name, value]) => (
              <div key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-4">
                <dt>{name}</dt>
                <dd className="break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
