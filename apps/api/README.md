# LunchSync API · Nghiệp vụ và giao dịch

Theo tr. 65–74, 75–91 và 103–111, API là nơi kiểm tra quyền, thời gian, trạng thái và số tiền. Client chỉ gửi ý định của người dùng. Các bố trí tệp, cơ chế khóa và cách xử lý trường hợp còn thiếu dưới đây là đề xuất triển khai.

## Mẫu tổ chức trong một module

```text
modules/order/
├── order.module.ts               Đăng ký phụ thuộc và hàm đọc tổng món
├── order.controller.ts           REST, ánh xạ DTO và lỗi
├── order.service.ts              Điều phối use case và giao dịch
├── order-item.model.ts           Quyền sở hữu, số lượng, thành tiền
├── item-share.model.ts           Danh sách người chia món
├── order.repository.ts           Truy vấn và cập nhật PostgreSQL
└── order.service.spec.ts         Kiểm tra cả trường hợp bị từ chối
```

Mỗi module xuất các thao tác cần cho module khác. Giữ bảng chuyển trạng thái ở Model. Tách truy vấn thành repository cạnh Model để truyền cùng một giao dịch qua nhiều thao tác. Dịch vụ điều phối đảm nhận phần công việc của lớp Control trong báo cáo.

| Module | Controller theo tr. 69 | Trách nhiệm và phụ thuộc |
|---|---|---|
| `session` | RoomController, SessionController | Nhận dạng guest, thành viên, quyền Host, PIN, chính sách, giờ chốt, chuyển trạng thái và nhật ký. |
| `decision` | DecisionController, PollController | Quay món, tạo poll, cập nhật phiếu. Gọi nghiệp vụ phòng khi có quán thắng. |
| `order` | OrderController | Kiểm phòng, lưu món và người chia. Cung cấp `getMemberSubtotals` cho billing và `getAggregatedSummary` cho Host. |
| `billing` | SettlementController, PaymentController, ReconciliationController | Đọc tổng món, dùng dịch vụ chia, quản lý hồ sơ, VietQR và đối soát. Yêu cầu đóng phòng khi đã thu đủ. |
| `support` | HistoryController, ReminderController | Đọc lịch sử, quản lý yêu thích, xuất ảnh, nhắc người trả. Tác vụ nhắc do Scheduler gọi nội bộ. |

**Đề xuất tránh phụ thuộc vòng** giữa session và billing. Dùng chung giao dịch và một cổng đọc tình trạng các khoản thu cho lệnh đóng phòng. Cả xác nhận cuối cùng lẫn đóng thủ công đều gọi cùng quy tắc đóng. Endpoint khóa phòng chỉ đổi trạng thái và phát sự kiện. S11 lấy bản tổng hợp từ OrderController.

## Cổng truy cập

1. Tạo và vào phòng lần đầu nhận tên hiển thị để cấp token, lưu `token_hash` theo tr. 78. Đề xuất chuyển token bằng cookie HttpOnly, Secure, SameSite và kiểm tra nguồn yêu cầu đổi dữ liệu. Áp dụng kiểm tra thành viên cho cả REST và kênh Socket.IO.
2. Từ tài nguyên đang thao tác, tìm phòng thực tế và vai trò `participant`. Một guest có thể là Host ở phòng này và Member ở phòng khác. Host cũng là Member nhưng chỉ chủ món được sửa món. PIN dùng để tham gia, ID phòng dùng cho các thao tác tiếp theo.
3. Mã lỗi đề xuất gồm `401` khi token không hợp lệ, `403` khi sai vai trò, `409` khi trạng thái hoặc hạn đã đổi, `422` khi dữ liệu sai. Với lỗi xung đột, web đọc lại trạng thái trước khi cho thao tác tiếp.

## Chuyển trạng thái phòng

Bảng ở tr. 72 là nguồn quy tắc chính. Từ chối mọi chuyển đổi ngoài bảng và lưu `room_log` cùng giao dịch đổi trạng thái.

| Từ | Đến | Thao tác và điều kiện |
|---|---|---|
| DRAFT | ORDERING | Host mở trực tiếp khi còn thời gian đặt. |
| DRAFT | DECIDING | Host tạo poll với ít nhất hai lựa chọn. |
| DECIDING | ORDERING | Host hoặc Scheduler đóng poll và đã chọn quán thắng. |
| ORDERING | LOCKED | Host khóa thủ công hoặc Scheduler thấy giờ máy chủ đã đến hạn. |
| LOCKED | ORDERING | Host mở lại, chưa có settlement và hạn mới lớn hơn giờ máy chủ. |
| LOCKED | SETTLING | Host nhập hóa đơn hợp lệ và kiểm tra chia tiền thành công. |
| SETTLING | CLOSED | Thu đủ hoặc Host xác nhận miễn toàn bộ khoản chưa đối soát. |
| DRAFT, DECIDING, ORDERING, LOCKED | CANCELLED | Host xác nhận hủy trước khi quyết toán. |

**Khi có nhiều yêu cầu đồng thời**, khóa dòng phòng trước khi kiểm tra trạng thái và lấy giờ hiện tại sau khi giành được khóa. Thêm, sửa, xóa và đổi danh sách chia đều yêu cầu `ORDERING` và `now < cut_off_time`. Đúng thời điểm hạn chốt phải từ chối ngay cả khi Scheduler chạy muộn. Lệnh khóa, mở lại, đổi hạn và quyết toán dùng cùng thứ tự khóa. Lịch cũ chạy lại phải kiểm tra hạn hiện tại.

## Quyết toán và tính tiền

Phối hợp UC-13 và UC-14 như sơ đồ tr. 57, thuật toán tr. 83–89 và giao dịch tr. 108, 113.

1. Mở giao dịch, khóa phòng, kiểm tra Host và `LOCKED`, chưa có hóa đơn. Kiểm tra `Tfood, Fship, Vapp ≥ 0` và `Vapp ≤ Tfood + Fship`. Chụp chính sách đã chọn lúc nhập hóa đơn.
2. Với mỗi món, lấy số lượng nhân đơn giá. Món chung chia đều cho đúng người được chọn. Chia đồng dư theo `joined_at` tăng dần, dùng `participant_id` để phân định nếu trùng giờ. Cộng đúng một lần vào các tổng `Sᵢ`.
3. Dùng những người có `Sᵢ > 0`, gồm cả Host nếu có đặt. Đặt `S = ΣSᵢ`. Tính `rawᵢ = Tfood × Sᵢ / S + shipᵢ − voucherᵢ`. Hai chiến lược `EQUAL` và `PROPORTIONAL` áp dụng độc lập cho phí và voucher. Mặc định phí đều, voucher theo tỷ lệ.
4. Dùng phân số với tử và mẫu BigInt. Làm tròn half-up đúng một lần ở cuối đến 1.000 đồng theo mặc định. Đề xuất dùng đơn vị 1 đồng khi tắt làm tròn, từ chối `S = 0` hoặc phần thô âm, cho Host sửa policy trước khi thử lại.
5. Tính `Rhost = Tfood + Fship − Vapp − ΣDᵢ` với `Dᵢ` đã làm tròn. Kiểm tra từng phần không âm, tổng chi tiết khớp hóa đơn và đối chiếu riêng `tổng phải thu + Dhost + Rhost`. Dùng `Dhost = 0` nếu Host không ăn. Hiển thị rõ phần dư có dấu, kể cả khi Host thu vượt số đã ứng do làm tròn.
6. Ghi một `settlement`, các `payment` UNPAID cho người khác Host có tiền phải trả, chuyển phòng sang SETTLING và ghi log. Bất kỳ lỗi nào cũng rollback về LOCKED. Đề xuất tự đóng qua UC-05 nếu không có khoản nào cần thu.
7. Sau commit mới gửi sự kiện và đăng ký nhắc nếu phòng còn SETTLING. Lỗi tạo QR có thể thử lại mà không tạo hóa đơn mới.

**Ví dụ tr. 89** dùng tiền món 210.000, phí 20.000 và voucher 30.000. Host, An, Bình và Chi có phần đã làm tròn là 55.000, 44.000, 67.000 và 35.000. Phần dư −1.000 thuộc Host. Ba khoản phải thu cộng lại 146.000, Host chịu 54.000. Tổng đúng 200.000 đồng. Dùng tỷ lệ gốc trong phép tính. Cột voucher đã hiển thị đến đồng ở tr. 89 cộng lại thành 30.001.

## Đối soát và thông báo

| Trạng thái đầu | Sự kiện | Trạng thái sau |
|---|---|---|
| UNPAID | Đúng người trả báo đã chuyển | REPORTED_PAID |
| REPORTED_PAID | Host xác nhận đã nhận | RECONCILED |
| REPORTED_PAID | Host từ chối kèm lý do có nội dung | DISPUTED |
| DISPUTED | Người trả kiểm tra và báo lại | REPORTED_PAID |

Chỉ cho phép thay đổi khi phòng đang SETTLING. Khóa phòng rồi khóa khoản thu, kiểm tra trạng thái gốc, ghi thay đổi cùng `payment_history`. Sau mỗi xác nhận, kiểm tra lại tất cả khoản. Đóng thủ công phải liệt kê mọi khoản chưa đối soát, nhận xác nhận rõ ràng và gắn `is_waived`. Giữ trạng thái thật của từng khoản. CLOSED và CANCELLED đều hết hiệu lực PIN và ngừng lịch.

## Ba hệ thống con

- **IQRService** dùng proxy bao quanh thư viện VietQR/EMV cục bộ. Đọc BIN, tài khoản, số tiền và mã tham chiếu ổn định từ server. Lỗi tạo QR thì hiện thông tin chuyển tiền bằng chữ. Khi thiếu hồ sơ, chỉ hiện số tiền, mã và nhắc Host bổ sung. QR mời vào phòng chỉ chứa URL tham gia.
- **ISessionScheduler** đề xuất dùng node-cron và một tiến trình NestJS cho prototype. Đọc lại hạn trong PostgreSQL khi khởi động, khóa phòng đã quá hạn và lập lịch lại phòng còn mở. Mở rộng phục hồi cả poll chưa đóng và nhắc thanh toán. Tác vụ nhắc chỉ chạy cho UNPAID hoặc DISPUTED chưa được miễn. Dừng khi phòng đã đóng.
- **IRealtimeGateway** dùng Socket.IO theo phòng và theo thành viên, dự phòng bằng HTTP polling. Phát sau commit. Bảng chia chung có thể hiển thị phần của từng người. Tài khoản nhận, mã, trạng thái, lý do và lịch sử đối soát chỉ đến Host và đúng người trả.

[Trang đầu](../../README.md) · [Hợp đồng API](../../packages/contracts/README.md) · [Kiểm thử tính tiền](../../tests/SPLIT-CASES.md)
