const AVATAR_SIZE_PX = 256;
const MAX_SOURCE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw input ceiling
const TARGET_MAX_DATA_URL_CHARS = 240_000;
const QUALITY_STEPS = [0.84, 0.72, 0.58];

/**
 * Center-crops and resizes a user-selected image file to a 256x256 JPEG data URL.
 */
export async function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (mime === 'image/svg+xml') {
    throw new Error('SVG images are not supported. Please choose a JPG, PNG, or WebP image.');
  }
  if (file.size <= 0) {
    throw new Error('The selected image file is empty.');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Image file is too large. Please choose an image under 15 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      throw new Error('Could not read image dimensions.');
    }

    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE_PX;
    canvas.height = AVATAR_SIZE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser could not process this image.');
    }

    // Dark backing prevents harsh white halos on transparent PNG/WebP uploads.
    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);

    for (const quality of QUALITY_STEPS) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= TARGET_MAX_DATA_URL_CHARS) {
        return dataUrl;
      }
    }

    const fallback = canvas.toDataURL('image/png');
    if (fallback.startsWith('data:image/png;base64,') && fallback.length <= 350_000) {
      return fallback;
    }

    throw new Error('Compressed image is still too large. Please choose a different image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode that image. Please try another file.'));
    img.src = src;
  });
}
