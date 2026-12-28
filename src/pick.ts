import { MAX_SECONDS, type Shot } from './components/Camera';

const MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

/** Vẽ ảnh lên canvas để thu nhỏ (tối đa 1600px) và đổi sang JPEG. */
export function toJpeg(src: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const k = Math.min(1, 1600 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('không nén được ảnh'))), 'image/jpeg', 0.82));
}

const duration = (url: string) => new Promise<number>((ok, fail) => {
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.onloadedmetadata = () => ok(v.duration);
  v.onerror = () => fail(new Error('không đọc được clip'));
  v.src = url;
});

/** Chuyển file chọn từ máy thành Shot; ném lỗi nếu không dùng được. */
export async function fileToShot(f: File): Promise<Shot> {
  if (f.type.startsWith('image/')) {
    const url = URL.createObjectURL(f);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const blob = await toJpeg(img, img.naturalWidth, img.naturalHeight);
      return { blob, type: 'image', ext: 'jpg', url: URL.createObjectURL(blob) };
    } catch {
      throw new Error(`Không đọc được ảnh ${f.name}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const ext = VIDEO_EXT[f.type];
  if (!ext) throw new Error(`Không hỗ trợ file ${f.name}`);
  if (f.size > MAX_BYTES) throw new Error(`Clip ${f.name} lớn hơn 50 MB`);
  const url = URL.createObjectURL(f);
  const sec = await duration(url).catch(() => 0); // máy không đọc được thời lượng thì chỉ giới hạn dung lượng
  if (sec > MAX_SECONDS + 1) { URL.revokeObjectURL(url); throw new Error(`Clip ${f.name} dài hơn ${MAX_SECONDS} giây`); }
  return { blob: f, type: 'video', ext, url };
}
