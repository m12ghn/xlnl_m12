// GET /api/errors — danh sách lỗi đọc trực tiếp từ tab "config_loi" (cột A: mã lỗi, cột B: tên lỗi).
// Sửa sheet là app thấy ở lần mở/chọn kế tiếp, không cần deploy.
import { googleToken } from './_google.js';

export default async function handler(req, res) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ ok: false, error: 'chưa đăng nhập' });
  const member = await fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/rpc/is_member`, {
    method: 'POST', body: '{}',
    headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: auth, 'Content-Type': 'application/json', 'Content-Profile': 'xlnl' },
  });
  if (!member.ok || (await member.json()) !== true) return res.status(403).json({ ok: false, error: 'không có quyền' });
  try {
    const token = await googleToken(JSON.parse(process.env.GOOGLE_SA_JSON));
    const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${process.env.XLNL_SHEET_ID}/values/${encodeURIComponent("'config_loi'!A2:B200")}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`không đọc được tab config_loi (${r.status})`);
    const errors = ((await r.json()).values || [])
      .map(([code, name]) => [String(code ?? '').trim(), String(name ?? '').trim()])
      .filter(([, name]) => name)
      .map(([code, name]) => (code ? `${code} - ${name}` : name).slice(0, 200));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, errors: [...new Set(errors)] });
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message });
  }
}
