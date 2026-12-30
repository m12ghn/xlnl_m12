import { useEffect, useState } from 'react';
import { cachedErrors, loadErrors, supabase, syncCase, caseCode, type Case } from '../supabase';

/** Sửa mã đơn / lỗi / ghi chú của phiếu đã gửi (hình/clip giữ nguyên). */
export default function CaseEdit({ c, onClose, onSaved }: { c: Case; onClose: () => void; onSaved: (msg: string) => void }) {
  const [order, setOrder] = useState(c.order_code);
  const [errors, setErrors] = useState<string[]>(cachedErrors);
  const [label, setLabel] = useState(c.error_label);
  const [note, setNote] = useState(c.note ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { loadErrors().then(setErrors); }, []);

  const codes = [...new Set(order.toUpperCase().split(',').map((o) => o.trim()).filter(Boolean))];
  const bad = !codes.length ? 'Nhập mã đơn' : codes.length > 5 ? 'Tối đa 5 mã đơn' : !label.trim() ? 'Chọn lỗi' : '';

  const save = async () => {
    setBusy(true);
    const { data, error } = await supabase.from('cases')
      .update({ order_code: codes.join(', '), error_label: label.trim(), note: note.trim() || null })
      .eq('id', c.id).select('id');
    if (error || !data?.length) { setBusy(false); setErr(error?.message ?? 'Bạn không có quyền sửa phiếu này'); return; }
    const warn = await syncCase(c.id);
    onSaved(`Đã sửa ${caseCode(c.code)}` + (warn ? ` — chưa lên Google Sheet: ${warn}` : ''));
  };

  return (
    <div>
      <label>Mã đơn (nhiều mã cách nhau dấu phẩy)
        <input value={order} autoCapitalize="characters" onChange={(e) => setOrder(e.target.value)} />
      </label>
      <label>Lỗi
        <select value={label} onChange={(e) => setLabel(e.target.value)}>
          {[...new Set([c.error_label, ...errors])].map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </label>
      <label>Ghi chú
        <textarea rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(err || bad) && <p className="err">{err || bad}</p>}
      <div className="row">
        <button className="btn primary" disabled={!!bad || busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        <button className="btn" disabled={busy} onClick={onClose}>Huỷ</button>
      </div>
    </div>
  );
}
