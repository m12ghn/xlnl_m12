/** Phiên đăng nhập XLNL trước mốc này phải đăng nhập lại (chỉ app này). Muốn bắt đăng nhập lại lần nữa thì tăng mốc (giây Unix). */
export const RELOGIN_AFTER = 1798737658;

/** Mỗi lần đăng nhập dùng được 3 ngày. */
export const MAX_AGE = 3 * 24 * 3600;
export const cutoffNow = (now = Date.now() / 1000) => Math.max(RELOGIN_AFTER, now - MAX_AGE);

/** Giờ đăng nhập của phiên nằm trong claim amr của token, giữ nguyên qua các lần làm mới token. */
export function isOldSession(accessToken: string, cutoff = cutoffNow()): boolean {
  try {
    const claims = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const times: number[] = (claims.amr ?? []).map((a: { timestamp?: number }) => a.timestamp).filter(Boolean);
    return times.length > 0 && Math.max(...times) < cutoff;
  } catch {
    return false; // không đọc được thì không đá người dùng ra
  }
}
