// POST /api/case-sync { id } — ghi 1 phiếu XLNL vào tab "XLNL" của Google Sheet (trùng ID thì ghi đè).
// Đọc Supabase bằng token người dùng (RLS), không dùng service_role. Chưa đặt XLNL_SHEET_ID thì bỏ qua.
import { googleToken, upsertSheetRow } from './_google.js';

const HEADER = ['Thời gian', 'Mã phiếu', 'Mã đơn', 'Lỗi', 'Ghi chú', 'Người ghi nhận (email)', 'Số hình/clip', 'Link hình/clip', 'ID'];
const MEDIA_OK = /^\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  const auth = req.headers.authorization || '';
  const id = req.body?.id;
  if (!auth.startsWith('Bearer ') || !/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ ok: false, error: 'yêu cầu không hợp lệ' });
  const sheetId = process.env.XLNL_SHEET_ID;
  if (!sheetId || !process.env.GOOGLE_SA_JSON) return res.json({ ok: true, skipped: true });

  const headers = { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: auth, 'Accept-Profile': 'xlnl' };
  const r = await fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/cases?id=eq.${id}&select=${encodeURIComponent('*,creator:profiles(email)')}`, { headers });
  const a = (r.ok ? await r.json() : [])[0];
  if (!a) return res.status(r.status === 401 ? 401 : 404).json({ ok: false, error: 'không tìm thấy phiếu hoặc không có quyền' });

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0];
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return res.status(400).json({ ok: false, error: 'không xác định được địa chỉ app' });
  const links = a.media.map((m) => m?.path).filter((p) => MEDIA_OK.test(p)).map((p) => `https://${host}/m?p=${encodeURIComponent(p)}`);
  const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(new Date(a.created_at));
  // valueInputOption=RAW trong upsertSheetRow nên chữ người dùng gõ không bị chạy thành công thức
  const row = [time, `XL-${String(a.code).padStart(4, '0')}`, a.order_code, a.error_label, a.note || '', a.creator?.email || '', links.length, links.join('\n'), a.id];
  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    await upsertSheetRow({ token, sheetId, tab: 'XLNL', header: HEADER, row, idCol: 8 });
    return res.json({ ok: true });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message || 'lỗi ghi Google Sheet' });
  }
}
