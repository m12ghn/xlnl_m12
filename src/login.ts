/** Google/Supabase trả lỗi đăng nhập về trên URL: đọc ra câu báo và trả lại URL đã bỏ các tham số lỗi. */
export function takeLoginError(href: string): { message: string; clean: string } {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const get = (k: string) => url.searchParams.get(k) || hash.get(k) || '';
  const error = get('error');
  if (!error) return { message: '', clean: href };
  const detail = `${get('error_code')} ${get('error_description')}`;
  const message = /expired|state/i.test(detail)
    ? 'Đăng nhập quá lâu nên hết hạn. Bấm đăng nhập lại.'
    : error === 'access_denied'
      ? 'Google chưa cho đăng nhập (đã bấm huỷ hoặc tài khoản bị chặn). Thử lại và chọn đúng tài khoản.'
      : `Đăng nhập lỗi: ${get('error_description') || error}`;
  for (const k of ['error', 'error_code', 'error_description', 'sb']) url.searchParams.delete(k);
  if (hash.has('error')) url.hash = '';
  return { message, clean: url.toString() };
}
