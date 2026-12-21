# PostgreSQL · 16 bảng gốc, bảng biên lai và lịch sử quay

Mô hình gốc ở hình 4.5, tr. 112 và từ điển dữ liệu tr. 113–120. Mỗi dòng dưới là một bước migration đề xuất. Chạy theo thứ tự trên một cơ sở dữ liệu trống ở CI. Thứ tự xây tính năng có thể khác thứ tự tạo bảng.

## Lược đồ

| Bước | Bảng | Ràng buộc và cách sử dụng |
|---|---|---|
| 001 | `guest`, `room` | `token_hash` duy nhất. `room.host_guest_id` tham chiếu guest. Hạn là TIMESTAMPTZ. PIN duy nhất trong các phòng còn hiệu lực. |
| 002 | `participant`, `split_policy`, `room_log` | Một membership cho mỗi cặp phòng và guest, một policy cho mỗi phòng. Log giữ trạng thái cũ, mới và người thực hiện, cho phép tác nhân hệ thống. |
| 003 | `dish_catalog`, `favorite_restaurant` | Tách danh sách món có thể quay khỏi quán từng guest lưu. Duy nhất theo guest và tên quán. |
| 004 | `poll`, `poll_option`, `vote` | Một poll mỗi phòng, một phiếu mỗi participant trong poll. Tạo poll trước rồi tạo option, sau đó bổ sung khóa ngoại `winner_option_id` để xử lý tham chiếu vòng. |
| 005 | `order_item`, `item_share` | Số lượng ≥ 1 và giá ≥ 0. Duy nhất theo món và participant được chia. Xóa món thì xóa danh sách chia liên quan. |
| 006 | `payment_profile`, `settlement` | Một hồ sơ nhận tiền mỗi guest. Một hóa đơn mỗi phòng, lưu `policy_snapshot` kiểu JSONB, `receipt_total` và `r_host` có dấu. |
| 007 | `payment`, `payment_history` | Duy nhất theo phòng và người trả. `amount_due ≥ 0`. Lưu `transfer_ref`, `is_waived`, thời điểm và lịch sử thay đổi, gồm người thao tác cùng lý do từ chối. |
| 008 | `payment_receipt` | Tùy chọn một ảnh JPEG cho từng dòng lịch sử báo chuyển. Khóa chính `history_id` tham chiếu `payment_history`. Chỉ trả ảnh qua API có kiểm quyền. |
| 009 | `roll_history` | Mỗi lượt quay món lưu phòng, người quay, món và thời điểm. Dùng cho nút “Lịch sử quay (N)” ở S06; đọc bằng `GET /rooms/{id}/rolls` (chỉ thành viên). |
| 010 | `roll_history` (chờ công bố) | Thêm `revealed_at` và `roll_number` (đánh số tuyệt đối “Lần N”, backfill dữ liệu cũ). Lượt quay nằm chờ đến khi người quay xong/skip mới công bố; mỗi phòng giữ 50 mục gần nhất, mục cũ hơn bị xoá nhưng số đếm trên nút vẫn tăng. |

Ngoài 18 bảng nghiệp vụ, `lunchsync_migration` lưu tên, checksum và thời điểm áp dụng migration. Mỗi lần API khởi động sẽ áp dụng migration mới và nạp danh mục món. Dữ liệu demo ở `seeds/meal-89.sql` chỉ dùng cho kiểm thử riêng.

## Tính toàn vẹn

- Dùng UUID cho khóa, BIGINT cho VND, CHECK cho miền trạng thái và chế độ chia. `settlement.receipt_total = t_food + f_ship − v_app`. Bảng trạng thái hợp lệ nằm trong Model.
- Theo tr. 113, tạo chỉ mục `room(pin)` duy nhất có điều kiện theo trạng thái, `room(state, cut_off_time)`, `participant(room_id)`, `order_item(room_id)`, `payment(room_id, status)` và `vote(poll_id)`. Tận dụng chỉ mục của UNIQUE có cùng tiền tố nếu đã đáp ứng truy vấn.
- Đề xuất thêm ràng buộc tối đa một Host mỗi phòng và kiểm tra khớp `host_guest_id` khi tạo. Không nhận ID người tham gia từ phòng khác cho phiếu, món chung hay payment. Option thắng và option được bầu phải thuộc đúng poll.
- Đề xuất tạo mã chuyển khoản một lần khi tạo payment, bảo đảm duy nhất và dùng lại qua các lần mở QR. Bổ sung `payment.last_reminded_at` cho UC-24 ở tuần 7. Dùng cập nhật có điều kiện để tránh nhắc trùng khi khởi động lại.
- Từ tr. 99, 113 và 118, bảng chia cần cả phần của Host nhưng payment chỉ có cho người khác Host. Đề xuất dựng lại bảng chia từ món đã khóa, số tiền hóa đơn và policy đã chụp. Ghi phiên bản thuật toán vào snapshot để xem lại hóa đơn theo đúng cách tính cũ.

## Dữ liệu mẫu và kiểm tra

| Bộ dữ liệu đề xuất | Mục đích |
|---|---|
| `catalog` | Món đang hoạt động, một món ngừng hoạt động, ít nhất hai quán giả lập để thử bỏ phiếu. |
| `meal-89` | Bốn người theo ví dụ tr. 89. Giữ phòng LOCKED để thử nhập hóa đơn, kiểm ba payment và phần Host. |
| `isolation` | Hai phòng, một người là Host ở phòng thứ nhất và Member ở phòng thứ hai, thêm một khách ngoài cả hai. |
| `cutoff` | Phòng chưa tới hạn, phòng đã quá hạn, poll hết hạn và phòng đang SETTLING. Dùng đồng hồ kiểm thử điều khiển được. |

Khi nâng cấp staging, sao lưu dữ liệu mẫu, chạy migration, kiểm tra ràng buộc và chạy lại kịch bản đặt món đến đóng phòng. Thử khôi phục bản sao trên cơ sở dữ liệu riêng trước buổi demo. Dùng dữ liệu giả, không đưa token thật hoặc thông tin tài khoản thật vào seed.

[Trang đầu](../README.md) · [Luồng giao dịch](../apps/api/README.md)
