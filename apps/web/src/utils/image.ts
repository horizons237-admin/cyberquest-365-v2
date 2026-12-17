const MAX_INPUT_BYTES = 15 * 1024 * 1024;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Center-crop an image file to a square and downscale it (re-encoding also strips EXIF/GPS metadata).
 * Returns WebP when supported, JPEG otherwise.
 */
export async function toSquareAvatar(file: File, size = 256): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size > MAX_INPUT_BYTES) {
    throw new Error('error.avatarInvalid');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('error.avatarInvalid');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('error.avatarInvalid');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();

  const webp = await canvasToBlob(canvas, 'image/webp', 0.85);
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.85);
  if (!jpeg) throw new Error('error.avatarInvalid');
  return jpeg;
}
