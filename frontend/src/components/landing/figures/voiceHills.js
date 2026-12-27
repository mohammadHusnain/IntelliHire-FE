const CELL = 3; // one printed dot, in CSS pixels
const COLOURS = ["#FFE7DD", "#FFC9B0", "#FFA179", "#FF7440", "#FF5A1F", "#DB430E", "#9C2F0C", "#55200F"].map((hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (255 << 24) | (b << 16) | (g << 8) | r;
});
// Ordered dithering: the order in which the dots of an 8 by 8 square fill up, from 0 to 1.
const ORDER = Array.from({ length: 64 }, (_, i) => {
  const x = i & 7, y = i >> 3, q = x ^ y;
  return (((q & 1) << 5) | ((y & 1) << 4) | ((q & 2) << 2) | ((y & 2) << 1) | ((q & 4) >> 1) | ((y & 4) >> 2)) / 64;
});
// Rows of hills, far to near: how high they stand and how tall and wide a syllable is, in CSS pixels at full height.
const ROWS = [[214, 138, 58], [172, 132, 74], [126, 122, 92], [78, 104, 118], [26, 92, 150]];
const FULL = 430;

const random = (row, k) => {
  const v = Math.sin(row * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Height of one row at `x`: the outline of somebody speaking, syllable by syllable, with a breath now and then. */
function ridge(row, x, time) {
  const [base, tall, wide] = ROWS[row];
  const near = Math.round(x / wide);
  let sum = 0;
  for (let k = near - 2; k <= near + 2; k++) {
    const breath = 0.35 + 0.65 * Math.abs(Math.sin(k * 0.47 + row * 1.9));
    const loud = (0.25 + 0.75 * random(row, k)) * breath * (1 + 0.16 * Math.sin(time * 0.7 + random(k, row) * 6.28));
    const d = (x - (k + (random(row + 9, k) - 0.5) * 0.7) * wide) / (wide * 0.46);
    sum += loud * Math.exp(-d * d);
  }
  return base + tall * Math.min(1.15, sum);
}

/**
 * Paints the hills as printed dots, one pixel a dot; CSS scales them up. `width` and `height` are the picture's size on
 * the page, `time` is in seconds, and `rise` lifts the hills around `at`, as if someone spoke there.
 */
export default function paintVoiceHills(canvas, { width, height, time, at = 0, rise = 0 }) {
  const w = Math.max(1, Math.ceil(width / CELL)), h = Math.max(1, Math.ceil(height / CELL));
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h);
  const dots = new Uint32Array(image.data.buffer);
  const scale = height / FULL;

  // The dot of the i in our name stands behind the hills.
  const sunX = (width * 0.78) / CELL, sunY = h * 0.17, sunR = (46 * scale) / CELL;
  for (let y = Math.max(0, Math.floor(sunY - sunR)); y <= Math.min(h - 1, sunY + sunR); y++) {
    for (let x = Math.max(0, Math.floor(sunX - sunR)); x <= Math.min(w - 1, sunX + sunR); x++) {
      if ((x - sunX) ** 2 + (y - sunY) ** 2 < sunR * sunR) dots[y * w + x] = COLOURS[4];
    }
  }

  for (let x = 0; x < w; x++) {
    const px = x * CELL;
    const lift = rise * Math.exp(-(((px - at) / 130) ** 2));
    ROWS.forEach((_, row) => {
      const top = h - ((ridge(row, px / scale, time) + lift * (18 + row * 11)) * scale) / CELL;
      const depth = (150 * scale) / CELL;
      for (let y = Math.max(0, Math.ceil(top)); y < h; y++) {
        // Darkest along the ridge, thinning into mist below it, so each row stands clear of the one in front.
        const tone = row + 2.1 * Math.max(0, 1 - (y - top) / depth);
        dots[y * w + x] = COLOURS[Math.min(COLOURS.length - 1, Math.floor(tone + ORDER[((y & 7) << 3) | (x & 7)]))];
      }
    });
  }
  ctx.putImageData(image, 0, 0);
}
