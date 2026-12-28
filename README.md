# XLNL M12
Cài đặt một lần:
1. Supabase: chạy `supabase/migration-001-init.sql`; Data API → Exposed schemas thêm `xlnl`; Authentication → URL Configuration thêm địa chỉ app vào Redirect URLs.
2. Vercel: biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `GOOGLE_SA_JSON`, `XLNL_SHEET_ID`.
3. Google Sheet: chia sẻ quyền Editor cho service account.
Thêm lỗi: thêm dòng vào bảng `xlnl.error_types` (label, sort).
