# CHANGELOG

## 0.18.0 – 01/01/2027
- Đăng nhập có hạn 3 ngày, chỉ kiểm tra lúc mở hoặc tải lại app.

## 0.17.0 – 01/01/2027
- Mọi máy đăng nhập lại một lần (chỉ XLNL); nút Đăng xuất chỉ đăng xuất máy đang bấm.

## 0.16.0 – 01/01/2027
- Nhật ký hoạt động và lỗi của app (bảng xlnl.app_events, migration-008); mất mạng thì gửi sau.

## 0.15.0 – 01/01/2027
- Đăng nhập: quay lại trang đăng nhập thì tự đọc lại phiên; hiện lý do khi đăng nhập lỗi; ghi số phiên bản.

## 0.14.0 – 31/12/2026
- Mất mạng lúc mở app: tự thử lại 2 lần, thêm nút "Thử lại", tự kết nối khi có mạng lại.

## 0.13.0 – 31/12/2026
- Ngày giờ và địa chỉ in ở góc trên phải theo mẫu; địa chỉ lấy từ OpenStreetMap, chưa lấy được thì in toạ độ.

## 0.12.0 – 31/12/2026
- Camera định vị: hiện toạ độ và in lên hình/clip.
- Icon app ngoài màn hình chính mới (M12 XLNL).

## 0.11.1 – 31/12/2026
- Khung camera hiện ngày giờ; thêm nút quay lại ở góc trái trên (camera và màn quét).

## 0.11.0 – 31/12/2026
- In ngày giờ lên hình chụp và clip quay trong app.

## 0.10.0 – 31/12/2026
- Nút/hướng dẫn cài app ra màn hình chính.

## 0.9.1 – 31/12/2026
- Hiện phần trăm khi tải hình/clip; mạng đứng 30 giây thì báo lỗi để gửi lại, không treo mãi.

## 0.9.0 – 31/12/2026
- Giảm chờ khi gửi: tải hình/clip lên ngầm ngay khi chụp/chọn; ghi Google Sheet chạy ngầm và đọc song song.
- Clip quay trong app giảm còn 1,2 Mbps (file nhẹ hơn khoảng 40%).

## 0.8.0 – 31/12/2026
- Edge Function `xlnl-clip`: lấy link tạm của hình/clip bằng khóa `CLIP_KEY` (cho tiện ích lên phiếu QLRR).

## 0.7.0 – 31/12/2026
- Chọn kho sau khi đăng nhập, lưu theo tài khoản; đổi được ở đầu trang. migration-007.

## 0.6.0 – 30/12/2026
- Chọn kho (HCM20, Sóng Thần, Tân Kim), ghi cột D. migration-006.
- Ghi vào tab theo cột Sheet của `config_loi` (01., 05.); đổi loại lỗi thì chuyển dòng sang tab mới.

## 0.5.0 – 30/12/2026
- Sửa phiếu: bỏ, chụp/quay thêm hoặc chọn thêm hình/clip. migration-005.

## 0.4.0 – 30/12/2026
- Sửa phiếu đã gửi (mã đơn, lỗi, ghi chú): chỉ người đăng và huynq@ghn.vn. migration-004.

## 0.3.0 – 28/12/2026
- Danh sách lỗi đọc trực tiếp từ tab `config_loi` của Google Sheet.
- Một phiếu nhập được tối đa 5 mã đơn. migration-003.
- Cài ra màn hình chính điện thoại (biểu tượng XLNL).

## 0.2.0 – 28/12/2026
- Chọn hình/clip có sẵn trên máy (clip tối đa 30 giây, 50 MB). migration-002.
- Sửa lỗi đăng nhập xong vẫn ở màn hình đăng nhập (địa chỉ quay về có dấu `#` thừa).

## 0.1.1 – 28/12/2026
- Ghi Google Sheet vào tab `Log`.

## 0.1.0 – 28/12/2026
- Quét/gõ mã đơn, chụp hình, quay clip 30 giây, chọn lỗi hoặc điền tay; lưu Supabase (schema xlnl) và ghi Google Sheet.
