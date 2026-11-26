/**
 * Image prep for diagnosis: read a File, downscale to a safe size, and
 * convert to JPEG via canvas when the browser cannot hand the format to the
 * model (HEIC/HEIF, or anything that is not PNG/JPEG/WebP).
 *
 * Firebase AI Logic accepts PNG/JPEG/WebP only, max 7 MB per image.
 */

export interface PreparedImage {
  base64: string; // no data: prefix
  mimeType: string;
  fileName: string;
  previewUrl: string; // data URL for display
  thumbnailUrl: string; // small data URL for history storage
}

const MAX_DIMENSION = 1024;
const THUMB_DIMENSION = 320;

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read this image file. Try a JPG or PNG photo.'));
    };
    img.src = url;
  });
}

function drawToJpeg(img: HTMLImageElement, maxDim: number, quality = 0.85): string {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function isSupportedType(file: File): boolean {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (isSupportedType(file) && file.size <= 7 * 1024 * 1024) {
    // Fast path: use the file as-is, but still build a small thumbnail.
    const base64 = await fileToBase64(file);
    let thumbnailUrl = '';
    try {
      const img = await loadImageElement(file);
      thumbnailUrl = drawToJpeg(img, THUMB_DIMENSION, 0.8);
    } catch {
      thumbnailUrl = '';
    }
    return {
      base64,
      mimeType: file.type,
      fileName: file.name,
      previewUrl: `data:${file.type};base64,${base64}`,
      thumbnailUrl,
    };
  }

  // Convert via canvas (HEIC/HEIF, oversized, or other formats).
  const img = await loadImageElement(file);
  const jpegUrl = drawToJpeg(img, MAX_DIMENSION, 0.85);
  const thumbnailUrl = drawToJpeg(img, THUMB_DIMENSION, 0.8);
  return {
    base64: jpegUrl.split(',')[1] ?? '',
    mimeType: 'image/jpeg',
    fileName: file.name.replace(/\.[^.]+$/, '') + '.jpg',
    previewUrl: jpegUrl,
    thumbnailUrl,
  };
}

/** Fetch a bundled sample photo and prepare it the same way as an upload. */
export async function prepareSample(url: string, fileName: string): Promise<PreparedImage> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load sample photo (${res.status}).`);
  const blob = await res.blob();
  return prepareImage(new File([blob], fileName, { type: blob.type || 'image/jpeg' }));
}
