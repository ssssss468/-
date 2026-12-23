const WATERMARK_IMAGE_EXT = /\.(jpe?g|png|webp|bmp)$/i;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatWatermarkTime(date: Date): string {
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
  ].join(' ');
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片读取失败'));
    image.src = url;
  });
}

function isWatermarkableImage(file: File): boolean {
  const type = file.type.toLowerCase();
  if (type === 'image/svg+xml' || type === 'image/gif' || type === 'image/heic' || type === 'image/heif') {
    return false;
  }
  return type.startsWith('image/') || WATERMARK_IMAGE_EXT.test(file.name);
}

export async function watermarkImageFile(
  file: File,
  at: Date = new Date(),
): Promise<File> {
  if (!isWatermarkableImage(file)) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return file;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, width, height);
    const text = formatWatermarkTime(at);
    const fontSize = Math.max(14, Math.round(Math.min(width, height) * 0.035));
    ctx.font = `600 ${fontSize}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textBaseline = 'bottom';
    const padding = Math.round(fontSize * 0.45);
    const textWidth = ctx.measureText(text).width;
    const boxHeight = fontSize + padding * 1.4;
    const boxX = padding * 0.6;
    const boxY = height - padding * 0.6 - boxHeight;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(boxX, boxY, textWidth + padding * 2, boxHeight);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fillText(text, boxX + padding, boxY + boxHeight - padding * 0.7);
    const keepPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, keepPng ? 'image/png' : 'image/jpeg', 0.92),
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const name = keepPng ? `${baseName}.png` : `${baseName}.jpg`;
    return new File([blob], name, { type: blob.type, lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}
