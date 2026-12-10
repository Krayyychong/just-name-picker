export const WALLPAPER_SOFT_LIMIT_BYTES = 3_000_000;

export function estimateDataUrlBytes(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor(b64.length * 0.75);
}

export function isTooLarge(dataUrl) {
  return estimateDataUrlBytes(dataUrl) > WALLPAPER_SOFT_LIMIT_BYTES;
}

export async function fileToCompressedDataUrl(file, { maxWidth = 1920, quality = 0.85 } = {}) {
  const img = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const scale = Math.min(1, maxWidth / img.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function applyWallpaperToStage(stageEl, dataUrl) {
  if (!dataUrl) {
    stageEl.style.backgroundImage = '';
    stageEl.classList.add('wallpaper-fallback');
    return;
  }
  stageEl.style.backgroundImage = `url("${dataUrl}")`;
  stageEl.classList.remove('wallpaper-fallback');
}
