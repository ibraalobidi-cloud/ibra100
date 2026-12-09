/**
 * ضغط صورة شعار (data URL) لتصغير حجم الإعدادات:
 * - قص الهوامش الشفافة الفارغة حول الشعار
 * - تصغير أكبر بُعد إلى maxSize بكسل
 * - حفظها بصيغة WebP (تدعم الشفافية وحجمها أصغر بكثير من PNG)
 * إن فشل الضغط أو لم يُصغّر الحجم تُعاد الصورة الأصلية كما هي.
 */
export async function compressLogo(dataUrl: string, maxSize: number, quality = 0.9): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  try {
    const img = await loadImage(dataUrl);
    const src = document.createElement('canvas');
    src.width = img.naturalWidth || img.width;
    src.height = img.naturalHeight || img.height;
    const sctx = src.getContext('2d');
    if (!sctx || !src.width || !src.height) return dataUrl;
    sctx.drawImage(img, 0, 0);

    // حدود المحتوى غير الشفاف
    const { data, width, height } = sctx.getImageData(0, 0, src.width, src.height);
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return dataUrl; // صورة شفافة بالكامل
    const pad = 2;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;

    const scale = Math.min(1, maxSize / Math.max(w, h));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * scale));
    out.height = Math.max(1, Math.round(h * scale));
    const octx = out.getContext('2d');
    if (!octx) return dataUrl;
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(src, minX, minY, w, h, 0, 0, out.width, out.height);

    let result = out.toDataURL('image/webp', quality);
    // متصفح لا يدعم WebP يُرجع PNG
    if (!result.startsWith('data:image/webp')) result = out.toDataURL('image/png');
    return result.length < dataUrl.length ? result : dataUrl;
  } catch {
    return dataUrl;
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** الحجم الذي يُعتبر بعده الشعار كبيراً ويستحق الضغط (بالحروف داخل data URL) */
export const LOGO_COMPRESS_THRESHOLD = 60 * 1024;
export const SCHOOL_LOGO_MAX = 500;
export const APP_LOGO_MAX = 160;
