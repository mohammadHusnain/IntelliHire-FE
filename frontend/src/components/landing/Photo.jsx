const files = import.meta.glob("@/assets/photos/*.webp", { eager: true, query: "?url", import: "default" });

// name: [width, height] of the largest file; the smaller ones have the same shape.
const SIZE = { team: [1750, 1430], candidate: [1200, 1126], "video-interview": [1440, 1072], interview: [1918, 1168] };

const setOf = (name) =>
  Object.entries(files)
    .map(([path, url]) => [path.match(/([a-z-]+)-(\d+)\.webp$/), url])
    .filter(([match]) => match[1] === name)
    .map(([match, url]) => ({ url, width: Number(match[2]) }))
    .sort((a, b) => a.width - b.width);

/**
 * A photograph from assets/photos in the size the screen needs, fetched when the reader comes near. `sizes` says how wide it is shown.
 * It stands in a frame (`className`) and drifts a little inside it as the page scrolls.
 */
export default function Photo({ name, alt, sizes, className = "" }) {
  const set = setOf(name);
  const [width, height] = SIZE[name];
  return (
    <span className={`lp-frame ${className}`}>
      <img
        src={set[1].url}
        srcSet={set.map((one) => `${one.url} ${one.width}w`).join(", ")}
        sizes={sizes}
        width={width}
        height={height}
        alt={alt}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
