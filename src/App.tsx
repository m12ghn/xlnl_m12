import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BUCKET, configured, supabase } from './supabase';
import CaseForm from './components/CaseForm';
import CaseList from './components/CaseList';

/** Tạo hồ sơ lần đầu; trả lỗi nếu tài khoản không được dùng app. */
async function ensureProfile(s: Session): Promise<string | null> {
  const allowed = await supabase.rpc('is_allowed');
  if (allowed.error) return 'Chưa kết nối được dữ liệu: ' + allowed.error.message;
  if (!allowed.data) return `${s.user.email} không dùng được app (chỉ @gmail.com hoặc @ghn.vn).`;
  const meta = s.user.user_metadata ?? {};
  const { error } = await supabase.from('profiles').upsert(
    { id: s.user.id, email: s.user.email!.toLowerCase(), full_name: meta.full_name ?? meta.name ?? null },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  return error ? 'Không tạo được hồ sơ: ' + error.message : null;
}

/** /m?p=<đường dẫn>: mở hình/clip từ Google Sheet, phải đăng nhập mới xem được. */
function MediaRedirect({ path }: { path: string }) {
  const [err, setErr] = useState('');
  useEffect(() => {
    supabase.storage.from(BUCKET).createSignedUrl(path, 600).then(({ data, error }) => {
      if (data) window.location.replace(data.signedUrl);
      else setErr(error?.message ?? 'không mở được');
    });
  }, [path]);
  return <p className="center">{err ? `Không mở được file: ${err}` : 'Đang mở file…'}</p>;
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [denied, setDenied] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<'new' | 'list'>('new');
  const uid = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setDenied(undefined);
    if (session) ensureProfile(session).then(setDenied);
  }, [uid]);

  if (!configured) return <p className="center">Thiếu biến VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.</p>;
  if (session === undefined) return <p className="center">Đang tải…</p>;

  if (!session) {
    const login = () => supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname + window.location.search, /* không kèm '#' thừa, nếu không token trả về bị hỏng */ queryParams: { prompt: 'select_account' } },
    });
    return (
      <div className="login card">
        <h1>XLNL M12</h1>
        <p className="muted">Chụp hình, quay clip xử lý ngoại lệ</p>
        <button className="btn primary big" onClick={login}>Đăng nhập bằng Google</button>
      </div>
    );
  }
  if (denied === undefined) return <p className="center">Đang tải…</p>;
  if (denied) {
    return (
      <div className="login card">
        <p className="err">{denied}</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Đăng xuất</button>
      </div>
    );
  }

  const media = window.location.pathname === '/m' ? new URLSearchParams(window.location.search).get('p') : null;
  if (media) return <MediaRedirect path={media} />;

  return (
    <div className="app">
      <header>
        <strong>XLNL M12</strong>
        <span className="muted small who">{session.user.email}</span>
        <button className="link" onClick={() => supabase.auth.signOut()}>Đăng xuất</button>
      </header>
      <nav>
        <button className={tab === 'new' ? 'active' : ''} onClick={() => setTab('new')}>📷 Ghi nhận</button>
        <button className={tab === 'list' ? 'active' : ''} onClick={() => setTab('list')}>📋 Đã gửi</button>
      </nav>
      {/* giữ form khi chuyển tab để không mất hình đang chụp */}
      <div hidden={tab !== 'new'}><CaseForm userId={session.user.id} active={tab === 'new'} /></div>
      {tab === 'list' && <CaseList userId={session.user.id} email={session.user.email ?? ''} />}
    </div>
  );
}
