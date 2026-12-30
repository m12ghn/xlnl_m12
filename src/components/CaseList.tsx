import { useEffect, useState } from 'react';
import { BUCKET, caseCode, fmtDT, supabase, syncCase, type Case } from '../supabase';
import CaseEdit from './CaseEdit';

export default function CaseList({ userId, email }: { userId: string; email: string }) {
  const [editId, setEditId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [rows, setRows] = useState<Case[] | null>(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const t = setTimeout(async () => {
      let query = supabase.from('cases').select('*, creator:profiles(full_name,email)').order('created_at', { ascending: false }).limit(50);
      const s = q.trim().replace(/[%*\\]/g, '');
      if (s) query = query.ilike('order_code', `%${s}%`);
      const { data, error } = await query;
      setMsg(error ? error.message : '');
      setRows((data as unknown as Case[]) ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q, reload]);

  const openFile = async (path: string) => {
    const w = window.open('', '_blank'); // mở trước để không bị chặn popup
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    if (data && w) w.location.href = data.signedUrl;
    else { w?.close(); setMsg(error?.message ?? 'Trình duyệt chặn cửa sổ mới'); }
  };
  const resync = async (c: Case) => {
    setMsg('Đang ghi…');
    const err = await syncCase(c.id);
    setMsg(err ? `${caseCode(c.code)} chưa lên sheet: ${err}` : `Đã ghi ${caseCode(c.code)} lên sheet`);
  };

  return (
    <div>
      <input type="search" placeholder="Tìm mã đơn" aria-label="Tìm mã đơn" value={q} onChange={(e) => setQ(e.target.value)} />
      {msg && <p role="status">{msg}</p>}
      {rows === null ? <p className="center">Đang tải…</p> : rows.length === 0 ? <p className="center muted">Chưa có phiếu nào.</p> : rows.map((c) => (
        <article className="card" key={c.id}>
          <div className="row between"><strong>{c.order_code}</strong><span className="muted small">{caseCode(c.code)}</span></div>
          <div>{c.warehouse && `${c.warehouse} · `}{c.error_label}</div>
          {c.note && <div className="muted">{c.note}</div>}
          <div className="muted small">{fmtDT(c.created_at)} · {c.creator?.full_name || c.creator?.email}</div>
          <div className="row wrap">
            {c.media.map((m, i) => <button key={m.path} className="btn" onClick={() => openFile(m.path)}>{m.type === 'image' ? '🖼' : '🎬'} {i + 1}</button>)}
            <button className="link" onClick={() => resync(c)}>Ghi lại lên sheet</button>
            {(c.created_by === userId || email.toLowerCase() === 'huynq@ghn.vn') && editId !== c.id && <button className="link" onClick={() => setEditId(c.id)}>✏️ Sửa</button>}
          </div>
          {editId === c.id && <CaseEdit c={c} onClose={() => setEditId(null)} onSaved={(t) => { setEditId(null); setMsg(t); setReload((n) => n + 1); }} />}
        </article>
      ))}
    </div>
  );
}
