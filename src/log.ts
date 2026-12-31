/** Nhật ký app: xếp hàng trên máy, có phiên đăng nhập + có mạng thì gửi vào xlnl.app_events. */
import { supabase } from './supabase';

const QUEUE = 'xlnl-log', DEVICE = 'xlnl-device', WHO = 'xlnl-who';
type Row = { happened_at: string; who: string | null; device: string; app_version: string; ua: string; event: string; detail: string | null };

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* máy chặn lưu */ } };
const read = (): Row[] => { try { return JSON.parse(get(QUEUE) || '[]'); } catch { return []; } };
const device = () => { let d = get(DEVICE); if (!d) { d = Math.random().toString(36).slice(2, 10); set(DEVICE, d); } return d; };

export const rememberWho = (email: string) => set(WHO, email);

let sending: Promise<void> | null = null;
export function flushLog(): Promise<void> {
  return (sending ??= (async () => {
    const rows = read();
    if (!rows.length) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const { error } = await supabase.from('app_events').insert(rows);
    // lỗi thì giữ lại gửi lần sau; bỏ đúng những dòng đã gửi (trong lúc gửi có thể có dòng mới)
    if (!error) set(QUEUE, JSON.stringify(read().filter((r) => !rows.some((s) => s.happened_at === r.happened_at && s.event === r.event))));
  })().catch(() => {}).finally(() => { sending = null; }));
}

export function logEvent(event: string, detail?: string): Promise<void> {
  set(QUEUE, JSON.stringify([...read(), {
    happened_at: new Date().toISOString(), who: get(WHO), device: device(), app_version: __APP_VERSION__,
    ua: navigator.userAgent.slice(0, 300), event, detail: detail?.slice(0, 1000) ?? null,
  }].slice(-100)));
  return flushLog();
}

window.addEventListener('online', () => { flushLog(); });
window.addEventListener('error', (e) => { logEvent('loi_app', `${e.message} @${e.filename}:${e.lineno}`); });
window.addEventListener('unhandledrejection', (e) => { logEvent('loi_app', String(e.reason?.message ?? e.reason)); });
