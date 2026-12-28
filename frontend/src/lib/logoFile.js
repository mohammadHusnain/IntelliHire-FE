// A company logo in any image format -> a clean PNG the server accepts: whole, its own colours, readable on white.

export const LOGO_ACCEPT = "image/*,.svg";
export const LOGO_HINT = "Any image, up to 10 MB. It is shown whole, in its own colours.";
const INPUT_MAX = 10 * 1024 * 1024;
const WORK_SIDE = 1024; // looked at in this size
const LOGO_SIDE = 512; // and stored in this one
const DARK_GROUND = "#1C1917";

const canvasOf = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  return [canvas, context];
};

async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("decode failed"));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** An SVG often has no size of its own, or a tiny one: it gets a large one, so it is drawn sharp. */
export function sizedSvg(text) {
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (root.nodeName !== "svg") throw new Error("not an svg");
  const length = (name) => (/%\s*$/.test(root.getAttribute(name) || "") ? 0 : parseFloat(root.getAttribute(name)) || 0);
  const box = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const width = box[2] || length("width") || 512;
  const height = box[3] || length("height") || 512;
  if (!(box[2] > 0 && box[3] > 0)) root.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const scale = WORK_SIDE / Math.max(width, height);
  root.setAttribute("width", width * scale);
  root.setAttribute("height", height * scale);
  return new XMLSerializer().serializeToString(root);
}

/**
 * What is really drawn in the pixels: its box without the empty (see-through or white) edges, and whether it is a
 * light drawing on nothing, which nobody would see on a white page. Null when the picture is empty.
 */
export function readLogo({ data, width, height }) {
  const alpha = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + 3]);
  const white = (i) => data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246;
  const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]];
  const onWhite = corners.every(([x, y]) => alpha(x, y) > 250 && white((y * width + x) * 4));
  let left = width, top = height, right = -1, bottom = -1, drawn = 0, edge = 0, lightEdge = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 12 || (onWhite && white(i))) continue;
      drawn += 1;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (data[i + 3] > 200 && [[-2, 0], [2, 0], [0, -2], [0, 2]].some(([dx, dy]) => alpha(x + dx, y + dy) < 60)) {
        edge += 1;
        if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] > 218) lightEdge += 1;
      }
    }
  }
  if (right < 0) return null;
  const box = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
  const seeThrough = corners.some(([x, y]) => alpha(x, y) < 12);
  // A white card with a drawing on it fills its box, and is fine on a white page as it is.
  const isCard = drawn > box.width * box.height * 0.9;
  return { box, needsDark: seeThrough && !isCard && lightEdge > edge * 0.6 };
}

/** -> { file, url }: the PNG to send and the same picture to show right away. Throws an error with a message for the person. */
export async function prepareLogo(file) {
  if (file.size > INPUT_MAX) throw new Error("Choose an image under 10 MB.");
  let work, context;
  try {
    const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
    const img = await loadImage(isSvg ? new Blob([sizedSvg(await file.text())], { type: "image/svg+xml" }) : file);
    const fit = Math.min(1, WORK_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    [work, context] = canvasOf(img.naturalWidth * fit, img.naturalHeight * fit);
    context.drawImage(img, 0, 0, work.width, work.height);
  } catch {
    throw new Error("This image can't be opened here. Save it as PNG or JPG and try again.");
  }
  const logo = readLogo(context.getImageData(0, 0, work.width, work.height));
  if (!logo) throw new Error("This image looks empty. Choose another one.");
  const { box, needsDark } = logo;
  const longest = Math.max(box.width, box.height);
  const room = needsDark ? longest * 0.12 : 0;
  const scale = Math.min(1, LOGO_SIDE / (longest + room * 2));
  const [out, draw] = canvasOf((box.width + room * 2) * scale, (box.height + room * 2) * scale);
  if (needsDark) {
    draw.fillStyle = DARK_GROUND;
    draw.fillRect(0, 0, out.width, out.height);
  }
  draw.drawImage(work, box.x, box.y, box.width, box.height, room * scale, room * scale, box.width * scale, box.height * scale);
  const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
  return { file: new File([blob], "logo.png", { type: "image/png" }), url: out.toDataURL("image/png") };
}
