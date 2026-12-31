import { MAX_SECONDS, type Shot } from './components/Camera';

const MAX_BYTES = 50 * 1024 * 1024;
const VIDEO_EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

/** Ví dụ "31 Dec 2026 at 15:10:51" theo đồng hồ máy. */
export function nowText() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `${d.getDate()} ${month} ${d.getFullYear()} at ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

let place: string[] = []; // địa chỉ (hoặc toạ độ) hiện tại, camera cập nhật
export const setPlace = (lines: string[]) => { place = lines; };

/** In ngày giờ và vị trí ở góc trên phải, chữ trắng viền bóng. */
export function stamp(g: CanvasRenderingContext2D, w: number, h: number) {
  const lines = [nowText(), ...place];
  const pad = Math.round(Math.min(w, h) * 0.04);
  let size = Math.max(16, Math.round(Math.min(w, h) * 0.042));
  g.font = `${size}px sans-serif`;
  const widest = Math.max(...lines.map((t) => g.measureText(t).width));
  if (widest > w - pad * 2) size = Math.floor((size * (w - pad * 2)) / widest); // địa chỉ dài thì thu chữ
  g.save();
  g.font = `${size}px sans-serif`;
  g.textAlign = 'right';
  g.textBaseline = 'top';
  g.fillStyle = '#fff';
  g.shadowColor = 'rgba(0,0,0,.85)';
  g.shadowBlur = size * 0.25;
  g.shadowOffsetY = 1;
  lines.forEach((t, i) => g.fillText(t, w - pad, pad + i * Math.round(size * 1.3)));
  g.restore();
}

/** Vẽ ảnh lên canvas để thu nhỏ (tối đa 1600px) và đổi sang JPEG. */
export function toJpeg(src: CanvasImageSource, w: number, h: number, withTime = false): Promise<Blob> {
  const k = Math.min(1, 1600 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0, c.width, c.height);
  if (withTime) stamp(g, c.width, c.height);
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
