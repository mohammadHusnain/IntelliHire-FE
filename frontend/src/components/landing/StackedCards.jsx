/** Full-width cards that slide over one another like sheets of paper while the page scrolls. On small screens they are a plain list. */
export default function StackedCards({ items, render }) {
  return (
    <ol className="relative grid gap-4 lg:gap-6">
      {items.map((item, index) => (
        <li key={item.key} className="lp-stacked lp-card" style={{ "--n": index }}>{render(item)}</li>
      ))}
    </ol>
  );
}
