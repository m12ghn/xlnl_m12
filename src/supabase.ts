import { createClient } from '@supabase/supabase-js';
import { logEvent } from './log';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const configured = Boolean(url && anon);
export const BUCKET = 'xlnl-media';
// Dùng chung project Supabase: mọi bảng của app này nằm trong schema xlnl
export const supabase = createClient(url || 'http://localhost', anon || 'missing', { db: { schema: 'xlnl' } });

export type Media = { path: string; type: 'image' | 'video' };
export const WAREHOUSES = ['HCM20', 'Sóng Thần', 'Tân Kim'];
export type Case = { warehouse: string | null;
  id: string; code: number; order_code: string; error_label: string; note: string | null;
  media: Media[]; created_by: string; created_at: string;
  creator: { full_name: string | null; email: string } | null;
};
export const caseCode = (n: number) => `XL-${String(n).padStart(4, '0')}`;
export const fmtDT = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const ERR_KEY = 'xlnl-errors';
export const cachedErrors = (): string[] => { try { return JSON.parse(localStorage.getItem(ERR_KEY) || '[]'); } catch { return []; } };
/** Danh sách lỗi từ tab config_loi; lỗi mạng thì dùng bản đã lưu trên máy. */
export async function loadErrors(): Promise<string[]> {
  const { data } = await supabase.auth.getSession();
  try {
    const res = await fetch('/api/errors', { headers: { Authorization: `Bearer ${data.session?.access_token}` } });
    const j = await res.json();
    if (!res.ok || !j.ok) return cachedErrors();
    localStorage.setItem(ERR_KEY, JSON.stringify(j.errors));
    return j.errors;
  } catch {
    return cachedErrors();
  }
}

/** Ghi 1 phiếu lên Google Sheet. Trả thông báo lỗi hoặc null. */
export async function syncCase(id: string): Promise<string | null> {
  const warn = await sendCase(id);
  if (warn) logEvent('loi_sheet', `${id}: ${warn}`);
  return warn;
}
async function sendCase(id: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return 'hết phiên đăng nhập';
  try {
    const res = await fetch('/api/case-sync', {
      method: 'POST',
      keepalive: true, // vẫn ghi nếu người dùng đóng app ngay sau khi gửi
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ id }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.ok) return j.skipped ? 'chưa cấu hình Google Sheet' : null;
    return j.error || `lỗi máy chủ (${res.status})`;
  } catch {
    return 'mất kết nối mạng';
  }
}

/** Tải 1 file vào bucket, báo phần trăm; mạng đứng 30 giây thì báo lỗi thay vì treo mãi. */
export async function uploadFile(path: string, blob: Blob, onProgress?: (percent: number) => void) {
  const { data } = await supabase.auth.getSession();
  await new Promise<void>((ok, fail) => {
    const xhr = new XMLHttpRequest();
    let timer = 0;
    const alive = () => { clearTimeout(timer); timer = window.setTimeout(() => xhr.abort(), 30_000); };
    const end = (err?: string) => {
      clearTimeout(timer);
      if (!err) return ok();
      logEvent('loi_tai_file', `${path} (${Math.round(blob.size / 1024)} KB): ${err}`);
      fail(new Error(err));
    };
    xhr.open('POST', `${url}/storage/v1/object/${BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${data.session?.access_token}`);
    xhr.setRequestHeader('apikey', anon);
    xhr.setRequestHeader('Content-Type', blob.type);
    xhr.upload.onprogress = (e) => { alive(); if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => end(xhr.status < 300 ? undefined : `máy chủ từ chối (${xhr.status})`);
    xhr.onerror = () => end('mất kết nối mạng');
    xhr.onabort = () => end('mạng quá yếu, không tải được');
    alive();
    xhr.send(blob);
  });
}
