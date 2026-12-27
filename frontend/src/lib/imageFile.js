/** An image file cropped to a square and scaled down, on a canvas. */
async function squareCanvas(file, size) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("decode failed"));
      img.src = url;
    });
    const s = Math.min(img.width, img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** For the demo build, which keeps the photo in the browser. */
export const squareDataUrl = async (file, size = 320) => (await squareCanvas(file, size)).toDataURL("image/jpeg", 0.85);

/** The server stores a small JPEG, so any other kind of image is turned into one here. */
export async function squareJpeg(file, size = 320) {
  const canvas = await squareCanvas(file, size);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))), "image/jpeg", 0.85));
}
