/**
 * Shrinks an image in the browser before upload so photos stay small enough to keep in the
 * database (and fast on the public page). Returns a JPEG data URL.
 */
/** Byte size of a base64 data URL. */
const dataUrlBytes = (url: string) => Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4);

/** Centre-crops to a square of `size` px and encodes as JPEG, lowering quality until it fits `maxBytes`. */
function squareJpeg(bitmap: ImageBitmap, size: number, maxBytes: number): string {
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(size, side);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak bisa memproses gambar');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  for (const q of [0.85, 0.75, 0.65, 0.5, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (dataUrlBytes(url) <= maxBytes) return url;
  }
  throw new Error('Foto tidak bisa diperkecil, coba foto lain');
}

/**
 * Student profile photo: a 400 px square (well under 120 KB) and a 96 px thumbnail for lists,
 * both made in the browser so the original photo is never uploaded.
 */
export async function studentPhotoPair(file: File): Promise<{ photo: string; thumb: string }> {
  if (!file.type.startsWith('image/')) throw new Error('File harus berupa gambar');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('File bukan gambar yang bisa dibaca. Pilih foto JPG atau PNG.');
  });
  try {
    return { photo: squareJpeg(bitmap, 400, 110 * 1024), thumb: squareJpeg(bitmap, 96, 18 * 1024) };
  } finally {
    bitmap.close();
  }
}

export async function resizeImage(file: File, maxSize = 600, quality = 0.85): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('File harus berupa gambar');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak bisa memproses gambar');
  ctx.fillStyle = '#ffffff'; // transparent PNGs become white, not black, in JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}
