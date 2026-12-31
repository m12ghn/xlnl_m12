import { useEffect, useRef, useState } from 'react';
import { cachedErrors, caseCode, loadErrors, supabase, syncCase, uploadFile, type Media } from '../supabase';
import Camera, { type Shot } from './Camera';
import Scanner from './Scanner';
import { fileToShot } from '../pick';
import { logEvent } from '../log';

const OTHER = 'other';
type Item = Shot & { up?: Promise<string>; done?: boolean; pct?: number }; // up = đang/đã tải lên, không tải trùng

/** Tải 1 file lên (chỉ 1 lần); lỗi thì lần gọi sau tải lại. */
function upload(s: Item, onProgress: () => void) {
  return (s.up ??= (async () => {
    const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${s.ext}`;
    await uploadFile(path, s.blob, (pct) => { s.pct = pct; onProgress(); });
    s.done = true;
    return path;
  })().catch((e) => { s.up = undefined; throw e; }));
}

export default function CaseForm({ userId, warehouse, active }: { userId: string; warehouse: string; active: boolean }) {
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

  // tải lên ngay khi vừa chụp/chọn, trong lúc người dùng còn đang chọn lỗi -> bấm Gửi là xong nhanh
  const [, setTick] = useState(0); // vẽ lại khi phần trăm tải đổi
  const redraw = () => setTick((n) => n + 1);
  useEffect(() => { shots.forEach((s) => { if (!s.done) upload(s, redraw).then(redraw, redraw); }); }, [shots]);
  const pending = shots.filter((s) => !s.done).length;
  const percent = Math.round(shots.reduce((a, s) => a + s.blob.size * (s.done ? 100 : s.pct ?? 0), 0) / (shots.reduce((a, s) => a + s.blob.size, 0) || 1));

  const codes = [...new Set(orders.map((o) => o.trim()).filter(Boolean))];
  const setOrderAt = (i: number, v: string) => setOrders((list) => list.map((o, x) => (x === i ? v.toUpperCase().replace(/,/g, '').slice(0, 64) : o)));
  const label = picked === OTHER ? otherText.trim() : picked;
  const missing = !codes.length ? 'Nhập hoặc quét mã đơn' : !shots.length ? 'Chụp hình hoặc quay clip' : !label ? 'Chọn lỗi' : '';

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
    for (let i = 0; i < shots.length; i++) {
      setBusy(`Đang tải file ${i + 1}/${shots.length}…`);
      try {
        media.push({ path: await upload(shots[i], redraw), type: shots[i].type });
      } catch (e) {
        setBusy('');
        setMsg({ ok: false, t: `Tải file lỗi: ${(e as Error).message}. Hình vẫn còn, bấm Gửi lại.` });
        return;
      }
    }
    setBusy('Đang lưu…');
    const { data, error } = await supabase.from('cases').insert({
      order_code: codes.join(', '), warehouse, error_label: label,
      note: note.trim() || null, media, created_by: userId,
    }).select('id,code').single();
    if (error) { setBusy(''); setMsg({ ok: false, t: `Lưu lỗi: ${error.message}. Bấm Gửi lại.` }); logEvent('loi_luu_phieu', error.message); return; }
    const saved = `Đã lưu ${caseCode(data.code)} · đơn ${codes.join(', ')}`;
    setMsg({ ok: true, t: saved });
    logEvent('tao_phieu', `${caseCode(data.code)} · ${codes.join(', ')} · ${label} · ${warehouse} · ${media.length} file`);
    // ghi sheet chạy ngầm, không bắt người dùng chờ
    syncCase(data.id).then((warn) => { if (warn) setMsg({ ok: false, t: `${saved} — chưa lên Google Sheet: ${warn}. Vào "Đã gửi" bấm "Ghi lại lên sheet".` }); });
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setOrders(['']); setPicked(''); setOtherText(''); setNote(''); setShots([]); setBusy('');
    orderRef.current?.focus();
  };

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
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

      {shots.length > 0 && !busy && <span className="muted small">{pending ? `Đang tải lên: còn ${pending} file (${percent}%)` : '✓ Đã tải xong hình/clip'}</span>}
      {msg && <p role="status" className={msg.ok ? 'ok' : 'err'}>{msg.t}</p>}
      <button className="btn primary big" disabled={!!missing || !!busy}>{busy ? (busy.startsWith('Đang tải file') ? `${busy} ${percent}%` : busy) : 'Gửi'}</button>
      {missing && !busy && <span className="muted small">{missing}</span>}

      {open === 'scan' && <Scanner onClose={() => setOpen(null)} onResult={(t) => { setOrderAt(scanAt, t.trim()); setOpen(null); }} />}
      {open === 'camera' && <Camera count={shots.length} onClose={() => setOpen(null)} onShot={(s) => setShots((v) => (v.length < 10 ? [...v, s] : v))} />}
    </form>
  );
}
