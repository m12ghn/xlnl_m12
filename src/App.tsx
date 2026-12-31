import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BUCKET, configured, supabase, WAREHOUSES } from './supabase';
import CaseForm from './components/CaseForm';
import CaseList from './components/CaseList';
import InstallHint from './components/InstallHint';
import { isNetworkError, retryNetwork } from './retry';
import { takeLoginError } from './login';
import { flushLog, logEvent, rememberWho } from './log';
import { isOldSession } from './relogin';

// scope 'local': chỉ đăng xuất app này trên máy này, không đụng máy khác hay BTBD/FleetOps
const signOutHere = async () => {
  await Promise.race([logEvent('dang_xuat'), new Promise((r) => setTimeout(r, 2000))]);
  await supabase.auth.signOut({ scope: 'local' });
};
let kicking = false;
/** Phiên quá 3 ngày hoặc cũ hơn mốc đăng nhập lại: đăng xuất máy này và coi như chưa đăng nhập. */
function usable(s: Session | null): Session | null {
  if (!s || !isOldSession(s.access_token)) return s;
  if (!kicking) {
    kicking = true;
    // chạy sau, không gọi Supabase ngay trong callback onAuthStateChange
    setTimeout(() => signOutHere().finally(() => { kicking = false; }), 0);
  }
  return null;
}

// Đọc lỗi đăng nhập ngay khi mở trang, rồi xoá khỏi địa chỉ để lần đăng nhập sau không mang theo
const loginError = takeLoginError(window.location.href);
if (loginError.message) {
  window.history.replaceState(null, '', loginError.clean);
  logEvent('loi_dang_nhap', loginError.message);
}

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
  const [warehouse, setWarehouse] = useState<string | null | undefined>(undefined); // undefined = đang tải
  const [khoErr, setKhoErr] = useState('');
  const [attempt, setAttempt] = useState(0); // tăng lên để thử kết nối lại
  const uid = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((e, s) => setSession(e === 'INITIAL_SESSION' ? usable(s) : s)); // chỉ xét hạn lúc mở app, không cắt ngang khi đang chụp
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setDenied(undefined);
    setWarehouse(undefined);
    if (!session) return;
    rememberWho(session.user.email ?? '');
    logEvent('mo_app');
    let stale = false;
    let kho: string | null = null;
    retryNetwork(async () => {
      const problem = await ensureProfile(session);
      if (problem) return problem;
      const { data, error } = await supabase.from('profiles').select('warehouse').eq('id', session.user.id).single();
      if (error) return 'Không đọc được hồ sơ: ' + error.message;
      kho = data.warehouse;
      return null;
    }).then((problem) => {
      if (stale) return;
      if (!problem) setWarehouse(kho);
      else logEvent('loi_ket_noi', problem);
      flushLog();
      setDenied(problem);
    });
    return () => { stale = true; };
  }, [uid, attempt]);
  useEffect(() => { if (session === null) logEvent('man_hinh_dang_nhap'); }, [session === null]);
  // Đang ở màn hình đăng nhập mà bấm quay lại / mở lại app: đọc lại phiên đã lưu trên máy
  useEffect(() => {
    if (session !== null) return;
    const recheck = () => { supabase.auth.getSession().then(({ data }) => { const s = usable(data.session); if (s) { logEvent('khoi_phuc_phien'); setSession(s); } }); };
    window.addEventListener('pageshow', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.removeEventListener('pageshow', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [session]);
  // Đang báo lỗi mà máy có mạng lại thì tự thử lại
  useEffect(() => {
    if (!denied || !isNetworkError(denied)) return;
    const again = () => setAttempt((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [denied]);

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
        {loginError.message && <p className="err">{loginError.message}</p>}
        <p className="muted small">Phiên bản {__APP_VERSION__}</p>
        <InstallHint />
      </div>
    );
  }
  if (denied === undefined) return <p className="center">Đang tải…</p>;
  if (denied) {
    return (
      <div className="login card">
        <p className="err">{isNetworkError(denied) ? 'Mất kết nối mạng. Kiểm tra Wi-Fi, 4G hoặc VPN rồi thử lại.' : denied}</p>
        <button className="btn primary big" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
        <button className="btn" onClick={signOutHere}>Đăng xuất</button>
      </div>
    );
  }

  const media = window.location.pathname === '/m' ? new URLSearchParams(window.location.search).get('p') : null;
  if (media) return <MediaRedirect path={media} />;

  const saveKho = async (w: string) => {
    setKhoErr('');
    const { error } = await supabase.from('profiles').update({ warehouse: w }).eq('id', session.user.id);
    if (error) setKhoErr('Không lưu được kho: ' + error.message);
    else setWarehouse(w);
  };
  if (!warehouse) {
    return (
      <div className="login card">
        <h1>Bạn làm ở kho nào?</h1>
        <p className="muted">Chọn một lần, lần sau app tự nhớ.</p>
        {WAREHOUSES.map((w) => <button key={w} className="btn big" onClick={() => saveKho(w)}>{w}</button>)}
        {khoErr && <p className="err">{khoErr}</p>}
      </div>
    );
  }

  return (
    <div className="app">
      <header>
        <strong>XLNL M12</strong>
        <span className="muted small who">{session.user.email}</span>
        <button className="link" onClick={signOutHere}>Đăng xuất</button>
      </header>
      <label>Kho
        <select value={warehouse} onChange={(e) => saveKho(e.target.value)}>
          {WAREHOUSES.map((w) => <option key={w}>{w}</option>)}
        </select>
      </label>
      {khoErr && <p className="err">{khoErr}</p>}
      <InstallHint />
      <nav>
        <button className={tab === 'new' ? 'active' : ''} onClick={() => setTab('new')}>📷 Ghi nhận</button>
        <button className={tab === 'list' ? 'active' : ''} onClick={() => setTab('list')}>📋 Đã gửi</button>
      </nav>
      {/* giữ form khi chuyển tab để không mất hình đang chụp */}
      <div hidden={tab !== 'new'}><CaseForm userId={session.user.id} warehouse={warehouse} active={tab === 'new'} /></div>
      {tab === 'list' && <CaseList userId={session.user.id} email={session.user.email ?? ''} />}
    </div>
  );
}
