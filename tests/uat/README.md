# Nghiệm thu LunchSync

Dùng hai hồ sơ trình duyệt riêng hoặc nhiều thiết bị truy cập cùng địa chỉ HTTPS. Với mỗi thao tác, ghi thiết bị, vai trò, thời gian, số lần chạm điều hướng và kết quả. Không ghi thông tin tài khoản hoặc ảnh biên lai thật vào phiếu thử.

## Vòng 1 · Đặt món và thanh toán

- [ ] Host tạo phòng. Thử PIN sai, vào bằng link hoặc QR, tải lại trang, kiểm tra không trùng người.
- [ ] Tạo bình chọn có hai quán và kiểm tra mở menu. Đổi phiếu, xử lý hòa và xác minh đúng quán được chọn.
- [ ] Thử món có ghi chú và món chia chung. Người khác không sửa được. Kiểm tra danh sách cập nhật ở thiết bị khác trong hai giây.
- [ ] Thử khóa đơn và mở lại trước quyết toán. Đặt hạn mới. Đúng giờ chốt, mọi yêu cầu sửa món phải bị từ chối.
- [ ] Lập phòng mẫu tr. 89 với tiền món Host, An, Bình, Chi lần lượt 58.000, 45.000, 72.000 và 35.000 đồng. Host nhập tiền món 210.000, phí 20.000, voucher 30.000. Ba khoản thu là 44.000, 67.000 và 35.000. Host chịu 54.000, đã tính phần dư −1.000.
- [ ] Mở VietQR khi thiếu hồ sơ rồi bổ sung tài khoản thử. Kiểm tra số tiền, mã và người nhận. Dừng trước bước chuyển tiền.
- [ ] Báo đã chuyển không có ảnh, từ chối có lý do, báo lại kèm ảnh giả. Kiểm tra chỉ Host và người trả xem được ảnh. Xác nhận đủ để tự đóng, kiểm tra lịch sử, ảnh xuất và mã phòng hết hạn.

## Vòng 2 · Lỗi biên và hồi quy

- [ ] Thử lại từng lỗi vòng 1. Thử 10 thành viên đồng thời trên staging, sau đó đo tốc độ đồng bộ với 30 người.
- [ ] Thử Host không gọi món và hai thành viên mỗi người 20.000, phí 1.000. Kiểm tra hai khoản 21.000, Host thu dư 1.000 đồng.
- [ ] Tắt máy chủ qua thời điểm chốt rồi khởi động lại. Ngắt WebSocket, thử polling và tải lại dữ liệu.
- [ ] Thử một phòng hủy trước quyết toán. Ở phòng khác, đóng khi thiếu tiền. Host phải thấy danh sách cần miễn và xác nhận tường minh.
- [ ] Đo thao tác vào phòng, thêm món, xem QR và báo đã chuyển trên điện thoại. Mỗi thao tác chính tối đa ba chạm điều hướng, ghi riêng thao tác nhập liệu.

| Vòng | Thiết bị | Tình huống | Mong đợi | Thực tế | Mức lỗi | Phụ trách | Kết quả thử lại |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |
