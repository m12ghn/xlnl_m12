import { useEffect, useState } from 'react';
import { BUCKET, cachedErrors, loadErrors, supabase, syncCase, caseCode, uploadFile, WAREHOUSES, type Case, type Media } from '../supabase';
import Camera, { type Shot } from './Camera';
import { fileToShot } from '../pick';
import { logEvent } from '../log';

type Added = Shot & { path?: string }; // path có rồi = đã tải lên, lưu lại không tải trùng

/** Sửa mã đơn, lỗi, ghi chú, hình/clip của phiếu đã gửi. */
export default function CaseEdit({ c, onClose, onSaved }: { c: Case; onClose: () => void; onSaved: (msg: string) => void }) {
  const [order, setOrder] = useState(c.order_code);
  const [warehouse, setWarehouse] = useState(c.warehouse ?? '');
  const [errors, setErrors] = useState<string[]>(cachedErrors);
  const [label, setLabel] = useState(c.error_label);
  const [note, setNote] = useState(c.note ?? '');
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<Media[]>(c.media);
  const [added, setAdded] = useState<Added[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [camera, setCamera] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { loadErrors().then(setErrors); }, []);
  useEffect(() => {
    supabase.storage.from(BUCKET).createSignedUrls(c.media.map((m) => m.path), 3600)
      .then(({ data }) => setUrls(Object.fromEntries((data ?? []).map((d) => [d.path ?? '', d.signedUrl ?? '']))));
  }, []);
  const total = kept.length + added.length;

  const pick = async (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const problems = files.length > 10 - total ? ['Tối đa 10 file mỗi phiếu'] : [];
    setErr(''); setBusy(true);
    const shots: Added[] = [];
    for (const f of files.slice(0, 10 - total)) {
      try { shots.push(await fileToShot(f)); } catch (e) { problems.push((e as Error).message); }
    }
    setAdded((v) => [...v, ...shots]);
    setBusy(false);
    setErr(problems.join('. '));
  };

  const codes = [...new Set(order.toUpperCase().split(',').map((o) => o.trim()).filter(Boolean))];
  const bad = !warehouse ? 'Chọn kho' : !codes.length ? 'Nhập mã đơn' : codes.length > 5 ? 'Tối đa 5 mã đơn' : !label.trim() ? 'Chọn lỗi' : !total ? 'Phiếu phải có ít nhất 1 hình/clip' : total > 10 ? 'Tối đa 10 file mỗi phiếu' : '';

  const save = async () => {
    setBusy(true); setErr('');
    const media: Media[] = [...kept];
    const month = new Date().toISOString().slice(0, 7);
    for (const s of added) {
      if (!s.path) {
        const path = `${month}/${crypto.randomUUID()}.${s.ext}`;
        try { await uploadFile(path, s.blob); } catch (e) { setBusy(false); setErr(`Tải file lỗi: ${(e as Error).message}. Bấm Lưu lại.`); return; }
        s.path = path;
      }
      media.push({ path: s.path, type: s.type });
    }
    const { data, error } = await supabase.from('cases')
      .update({ order_code: codes.join(', '), warehouse, error_label: label.trim(), note: note.trim() || null, media })
      .eq('id', c.id).select('id');
    if (error || !data?.length) { setBusy(false); setErr(error?.message ?? 'Bạn không có quyền sửa phiếu này'); logEvent('loi_sua_phieu', `${caseCode(c.code)}: ${error?.message ?? 'không có quyền'}`); return; }
    const changes = [
      ['mã đơn', c.order_code, codes.join(', ')], ['kho', c.warehouse ?? '', warehouse],
      ['lỗi', c.error_label, label.trim()], ['ghi chú', c.note ?? '', note.trim()],
    ].filter(([, a, b]) => a !== b).map(([k, a, b]) => `${k}: "${a}" → "${b}"`);
    if (added.length || kept.length !== c.media.length) changes.push(`file: bỏ ${c.media.length - kept.length}, thêm ${added.length}`);
    logEvent('sua_phieu', `${caseCode(c.code)} · ${changes.join('; ') || 'không đổi'}`);
    const warn = await syncCase(c.id);
    onSaved(`Đã sửa ${caseCode(c.code)}` + (warn ? ` — chưa lên Google Sheet: ${warn}` : ''));
  };

  return (
    <div>
      <label>Kho
        <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)}>
          <option value="">— Chọn kho —</option>
          {WAREHOUSES.map((w) => <option key={w}>{w}</option>)}
        </select>
      </label>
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
      <div className="field">Hình / clip
        <div className="thumbs">
          {kept.map((m, i) => (
            <figure key={m.path}>
              {m.type === 'image' ? <img src={urls[m.path] || undefined} alt={`Hình ${i + 1}`} /> : <video src={urls[m.path] || undefined} controls playsInline />}
              <button type="button" aria-label={`Bỏ file ${i + 1}`} disabled={busy} onClick={() => setKept(kept.filter((x) => x !== m))}>✕</button>
            </figure>
          ))}
          {added.map((s, i) => (
            <figure key={s.url}>
              {s.type === 'image' ? <img src={s.url} alt={`Hình mới ${i + 1}`} /> : <video src={s.url} controls playsInline />}
              <button type="button" aria-label={`Bỏ file mới ${i + 1}`} disabled={busy} onClick={() => setAdded(added.filter((x) => x !== s))}>✕</button>
            </figure>
          ))}
        </div>
        <button type="button" className="btn" disabled={busy || total >= 10} onClick={() => setCamera(true)}>📷 Chụp hình / quay clip</button>
        <label className={'btn file' + (busy || total >= 10 ? ' off' : '')}>🖼 Chọn từ máy
          <input type="file" accept="image/*,video/*" multiple disabled={busy || total >= 10} onChange={(e) => pick(e.target)} />
        </label>
      </div>
      {camera && <Camera count={total} onClose={() => setCamera(false)} onShot={(s) => setAdded((v) => (kept.length + v.length < 10 ? [...v, s] : v))} />}
      {(err || bad) && <p className="err">{err || bad}</p>}
      <div className="row">
        <button className="btn primary" disabled={!!bad || busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        <button className="btn" disabled={busy} onClick={onClose}>Huỷ</button>
      </div>
    </div>
  );
}
