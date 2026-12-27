const EASE = [0.22, 1, 0.36, 1];
export const SPRING_POPUP = { type: "spring", stiffness: 300, damping: 32 };

export const tween = (duration = 0.6, delay = 0) => ({ duration, delay, ease: EASE });

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}
