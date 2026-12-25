/** Stops the page scrolling behind a dialog or menu. The scrollbar's space is kept, so nothing shifts. Returns the undo. */
export function lockScroll() {
  const root = document.documentElement;
  const { overflow, scrollbarGutter } = root.style;
  if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
  root.style.overflow = "hidden";
  return () => {
    root.style.overflow = overflow;
    root.style.scrollbarGutter = scrollbarGutter;
  };
}

export const isScrollLocked = () => document.documentElement.style.overflow === "hidden";
