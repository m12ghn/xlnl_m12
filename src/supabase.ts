import { createClient } from '@supabase/supabase-js';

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
