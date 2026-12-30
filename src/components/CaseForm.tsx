import { useEffect, useRef, useState } from 'react';
import { BUCKET, cachedErrors, caseCode, loadErrors, supabase, syncCase, WAREHOUSES, type Media } from '../supabase';
import Camera, { type Shot } from './Camera';
import Scanner from './Scanner';
import { fileToShot } from '../pick';

const OTHER = 'other';
type Item = Shot & { path?: string }; // path có rồi = đã tải lên, gửi lại không tải trùng

export default function CaseForm({ userId, active }: { userId: string; active: boolean }) {
  const [warehouse, setWarehouse] = useState(() => localStorage.getItem('xlnl-kho') ?? ''); // nhớ kho lần trước
  const [orders, setOrders] = useState(['']);
  const [scanAt, setScanAt] = useState(0); // ô mã đơn đang quét
  const [errors, setErrors] = useState<string[]>(cachedErrors);
  const [picked, setPicked] = useState('');
  const [otherText, setOtherText] = useState('');
  const [note, setNote] = useState('');
  const [shots, setShots] = useState<Item[]>([]);
  const [open, setOpen] = useState<'scan' | 'camera' | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const orderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!active) { setOpen(null); return; }
    const refresh = () => { if (document.visibilityState === 'visible') loadErrors().then(setErrors); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [active]);

  const codes = [...new Set(orders.map((o) => o.trim()).filter(Boolean))];
  const setOrderAt = (i: number, v: string) => setOrders((list) => list.map((o, x) => (x === i ? v.toUpperCase().replace(/,/g, '').slice(0, 64) : o)));
  const label = picked === OTHER ? otherText.trim() : picked;
  const missing = !warehouse ? 'Chọn kho' : !codes.length ? 'Nhập hoặc quét mã đơn' : !shots.length ? 'Chụp hình hoặc quay clip' : !label ? 'Chọn lỗi' : '';

  const remove = (i: number) => { URL.revokeObjectURL(shots[i].url); setShots(shots.filter((_, x) => x !== i)); };

  const pick = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = ''; // để chọn lại đúng file đó vẫn nhận
    const room = 10 - shots.length;
    const problems = files.length > room ? ['Tối đa 10 file mỗi phiếu'] : [];
    setMsg(null);
    setBusy('Đang đọc file…');
    const added: Item[] = [];
    for (const f of files.slice(0, room)) {
      try { added.push(await fileToShot(f)); } catch (e) { problems.push((e as Error).message); }
    }
    setShots((v) => [...v, ...added].slice(0, 10));
    setBusy('');
    if (problems.length) setMsg({ ok: false, t: problems.join('. ') });
  };

  const submit = async () => {
    if (missing || busy) return;
    setMsg(null);
    const media: Media[] = [];
    const month = new Date().toISOString().slice(0, 7);
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      setBusy(`Đang tải file ${i + 1}/${shots.length}…`);
      if (!s.path) {
        const path = `${month}/${crypto.randomUUID()}.${s.ext}`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, s.blob, { contentType: s.blob.type });
        if (error) { setBusy(''); setMsg({ ok: false, t: `Tải file lỗi: ${error.message}. Hình vẫn còn, bấm Gửi lại.` }); return; }
        s.path = path;
      }
      media.push({ path: s.path, type: s.type });
    }
    setBusy('Đang lưu…');
    const { data, error } = await supabase.from('cases').insert({
      order_code: codes.join(', '), warehouse, error_label: label,
      note: note.trim() || null, media, created_by: userId,
    }).select('id,code').single();
    if (error) { setBusy(''); setMsg({ ok: false, t: `Lưu lỗi: ${error.message}. Bấm Gửi lại.` }); return; }
    setBusy('Đang ghi Google Sheet…');
    const warn = await syncCase(data.id);
    setMsg({ ok: true, t: `Đã lưu ${caseCode(data.code)} · đơn ${codes.join(', ')}` + (warn ? ` — chưa lên Google Sheet: ${warn}` : '') });
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setOrders(['']); setPicked(''); setOtherText(''); setNote(''); setShots([]); setBusy('');
    orderRef.current?.focus();
  };

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label>Kho *
        <select value={warehouse} onChange={(e) => { setWarehouse(e.target.value); localStorage.setItem('xlnl-kho', e.target.value); }}>
          <option value="">— Chọn kho —</option>
          {WAREHOUSES.map((w) => <option key={w}>{w}</option>)}
        </select>
      </label>

      <div className="field">1. Mã đơn *
        {orders.map((o, i) => (
          <span className="row" key={i}>
            {/* máy quét cầm tay gõ mã rồi nhấn Enter: chặn gửi form */}
            <input ref={i === 0 ? orderRef : undefined} value={o} maxLength={64} autoFocus autoCapitalize="characters" autoComplete="off"
              aria-label={`Mã đơn ${i + 1}`} placeholder="Gõ hoặc quét mã" onChange={(e) => setOrderAt(i, e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
            <button type="button" className="btn" onClick={() => { setScanAt(i); setOpen('scan'); }}>▣ Quét</button>
            {orders.length > 1 && <button type="button" className="btn" aria-label={`Bỏ mã đơn ${i + 1}`} onClick={() => setOrders(orders.filter((_, x) => x !== i))}>✕</button>}
          </span>
        ))}
        {orders.length < 5 && <button type="button" className="link" disabled={!orders[orders.length - 1].trim()} onClick={() => setOrders([...orders, ''])}>+ Thêm mã đơn (tối đa 5)</button>}
      </div>

      <div className="field">2. Hình / clip *
        <button type="button" className="btn big" onClick={() => setOpen('camera')}>📷 Chụp hình / quay clip</button>
        <label className={'btn big file' + (busy || shots.length >= 10 ? ' off' : '')}>🖼 Chọn từ máy
          <input type="file" accept="image/*,video/*" multiple disabled={!!busy || shots.length >= 10} onChange={(e) => pick(e.target)} />
        </label>
        {shots.length > 0 && (
          <div className="thumbs">
            {shots.map((s, i) => (
              <figure key={s.url}>
                {s.type === 'image' ? <img src={s.url} alt={`Hình ${i + 1}`} /> : <video src={s.url} controls playsInline />}
                <button type="button" aria-label={`Xoá file ${i + 1}`} disabled={!!busy} onClick={() => remove(i)}>✕</button>
              </figure>
            ))}
          </div>
        )}
      </div>

      <label>3. Lỗi *
        <select value={picked} onChange={(e) => setPicked(e.target.value)} onFocus={() => loadErrors().then(setErrors)}>
          <option value="">— Chọn lỗi —</option>
          {[...new Set(picked && picked !== OTHER ? [...errors, picked] : errors)].map((e) => <option key={e} value={e}>{e}</option>)}
          <option value={OTHER}>Khác (điền tay)</option>
        </select>
      </label>
      {picked === OTHER && (
        <label>Mô tả lỗi *
          <input value={otherText} maxLength={200} onChange={(e) => setOtherText(e.target.value)} />
        </label>
      )}
      <label>Ghi chú
        <textarea rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </label>

      {msg && <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>}
      <button className="btn primary big" disabled={!!missing || !!busy}>{busy || 'Gửi'}</button>
      {missing && !busy && <span className="muted small">{missing}</span>}

      {open === 'scan' && <Scanner onClose={() => setOpen(null)} onResult={(t) => { setOrderAt(scanAt, t.trim()); setOpen(null); }} />}
      {open === 'camera' && <Camera count={shots.length} onClose={() => setOpen(null)} onShot={(s) => setShots((v) => (v.length < 10 ? [...v, s] : v))} />}
    </form>
  );
}
