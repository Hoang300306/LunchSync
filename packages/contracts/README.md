# Ma trận triển khai 25 use case

Đọc theo tr. 16–35, 46–63, 73–74 và 103–111. Mã S ứng với màn hình tr. 121–136. T là tuần dự kiến hoàn tất. M là người chịu trách nhiệm chính, M5 phối hợp phần web và M6 phụ trách kiểm thử. Các tuần, tiêu chí cụ thể hóa và API có dấu **+** là đề xuất. Mọi đường dẫn dùng HTTPS. `{id}` là UUID của tài nguyên đứng trước nó.

## Bảng đối chiếu

| Use case | Tuần · người | Màn hình · controller | API hoặc tác vụ | Nghiệm thu | Tr. |
|---|---|---|---|---|---|
| UC-01 Tạo phòng | T3 · M3 | S01, S02, S04 · Room | `POST /rooms` và + `POST /rooms/{id}/open` | Tạo DRAFT với Host, policy, PIN 6 ký tự, URL và QR mời. Host có thể mở đặt món trực tiếp. | 18, 46 |
| UC-02 Vào phòng | T3 · M3 | S01, S03, S04 · Room | `POST /rooms/join` và `GET /rooms/{id}` | PIN, link và QR vào cùng phòng. Vào lại cùng token chỉ có một participant. Từ chối PIN đã hết hạn. | 19, 47 |
| UC-03 Đặt hạn chốt | T3 · M3 | S02, S05 · Session | `PATCH /rooms/{id}/cutoff` | Chỉ Host đổi sang thời điểm tương lai khi DRAFT, DECIDING hoặc ORDERING. Hẹn lại giờ và đồng bộ đồng hồ. | 19–20, 48 |
| UC-04 Khóa phòng | T4 · M3 | S04, S11 · Session | `POST /rooms/{id}/lock` hoặc Scheduler | Host khóa sớm hoặc máy chủ tự khóa. Hai cách cùng chạy chỉ khóa một lần. Sau đó mọi ghi món bị từ chối. | 20–21, 49 |
| UC-05 Đóng phòng | T6 · M3 | S04, S16, S18 · Session | `POST /rooms/{id}/close` hoặc sau xác nhận cuối | Tự đóng khi thu đủ. Đóng sớm cần cảnh báo và Host xác nhận miễn khoản còn lại. Hủy PIN, lưu lịch sử. | 21, 52 |
| UC-06 Quay món | T5 · M2 | S06 · Decision | `POST /rooms/{id}/roll` và + `POST /rooms/{id}/roll/accept` | Thành viên lọc nhóm món, quay lại và thấy kết quả chung. Chỉ Host lưu lựa chọn. | 23, 53 |
| UC-07 Tạo bình chọn | T5 · M2 | S07 · Poll | `POST /rooms/{id}/polls` | Host tạo ít nhất hai lựa chọn. Tạo poll và chuyển DECIDING đồng thời. Không tạo poll thứ hai. | 23–24, 54 |
| UC-08 Bỏ phiếu | T6 · M2 | S08 · Poll | `PUT /polls/{id}/vote` và `POST /polls/{id}/close` hoặc Scheduler | Mỗi người một phiếu, đổi được trước hạn. Chọn bên thắng, xử lý hòa, lưu quán và chuyển ORDERING. | 24–25, 54 |
| UC-09 Xem menu | T5 · M2 | S06, S08 · Poll | Dùng `deepLink` từ `GET /rooms/{id}` | Mở menu GrabFood hoặc ShopeeFood khi có link. Quay lại vẫn giữ phòng và phiếu. | 25, 54 |
| UC-10 Đăng ký món | T4 · M4 | S09, S10 · Order | `GET /rooms/{id}/items` và `POST /rooms/{id}/items` | Cần ORDERING và giờ máy chủ trước hạn. Tên có nội dung, số lượng ≥ 1, đơn giá ≥ 0. Cập nhật tổng trong 2 giây. | 25–26, 55 |
| UC-11 Sửa hoặc xóa | T4 · M4 | S09, S10, S18 · Order | `PUT /items/{id}` và `DELETE /items/{id}` | Kiểm chủ món và hạn như khi thêm. Đổi ID sang món của người khác phải bị từ chối. | 26–27, 56 |
| UC-12 Tổng hợp đơn | T4 · M4 | S11 · Order | `GET /rooms/{id}/summary` | Có ít nhất một món. Host xem số người, tổng tiền, nhóm theo tên và ghi chú, giữ ghi chú theo người. Sao chép bản chốt. | 27, 49, 83 |
| UC-13 Nhập hóa đơn | T5 · M4 | S12, S18 · Settlement | `POST /rooms/{id}/settlement` | Host, LOCKED, chưa có hóa đơn. Kiểm ba số tiền và policy. Gửi hai lần chỉ ghi một hóa đơn. | 28, 57 |
| UC-14 Chia tiền | T5 · M4 | S13 · Settlement | Chạy trong UC-13, đọc `GET /rooms/{id}/breakdown` | Tổng phần đã tròn và phần dư khớp hóa đơn. Sai thì rollback, đúng thì lưu và chuyển SETTLING. | 29, 57, 89 |
| UC-15 VietQR | T6 · M4 | S15 · Payment | `GET /rooms/{id}/my-payment` | Đúng người, đúng tài khoản nhận, số tiền và mã. Kiểm cả lỗi tạo QR và thiếu hồ sơ. | 30, 59 |
| UC-16 Báo đã chuyển | T6 · M3 | S15 · Payment | `POST /payments/{id}/report` | Người trả báo từ UNPAID hoặc DISPUTED, nhận REPORTED_PAID. Host được thông báo riêng. | 30–31, 60 |
| UC-17 Xác nhận | T6 · M3 | S16 · Reconciliation | `POST /payments/{id}/confirm` | Chỉ Host xác nhận khoản đã báo. Ghi lịch sử, báo người trả và kiểm tra tự đóng ngay. | 31, 61 |
| UC-18 Mở lại | T4 · M3 | S05 · Session | `POST /rooms/{id}/reopen` | Chỉ từ LOCKED khi chưa có hóa đơn. Đặt hạn mới, ghi log và bỏ hiệu lực lịch cũ. | 21–22, 50 |
| UC-19 Hủy phòng | T4 · M3 | S04, S18 · Session | `POST /rooms/{id}/cancel` | Host xác nhận trước SETTLING. Hủy lịch, vô hiệu PIN, mọi thành viên thấy CANCELLED. | 22–23, 51 |
| UC-20 Món chung | T7 · M4 | S10 · Order | `POST /rooms/{id}/items` hoặc `PUT /items/{id}` với `sharedIds` | Chọn ít nhất một người cùng phòng. Không trùng người, chia đều, đồng lẻ theo thứ tự tham gia. Sửa được danh sách. | 27–28, 55, 83 |
| UC-21 Từ chối | T6 · M3 | S16, S18 · Reconciliation | `POST /payments/{id}/reject` | Host phải ghi lý do. Lưu DISPUTED và lịch sử, người trả nhận lý do và có thể báo lại. | 32, 61 |
| UC-22 Hồ sơ nhận tiền | T4 · M4 | S14 · Payment | `PUT /me/payment-profile` và + `GET /me/payment-profile` | Host xem số đã che, lưu BIN, số tài khoản và chủ tài khoản. Không thu thông tin đăng nhập ngân hàng. | 32–33, 58 |
| UC-23 Lịch sử và yêu thích | T7 · M2 | S17, S07 · History | `GET /me/history` và `GET / POST / DELETE /me/favorites` | Chỉ phòng CLOSED mà guest đã tham gia. Thêm, bỏ và dùng quán đã lưu khi tạo poll. | 33, 63 |
| UC-24 Nhắc thanh toán | T7 · M3 | Thông báo riêng · Reminder | `sendReminders(roomId)` do Scheduler gọi | Chỉ nhắc UNPAID và DISPUTED trong SETTLING. Có tiền, link đến S15 và thời điểm nhắc. Dừng khi đóng. | 34, 62, 110 |
| UC-25 Xuất ảnh | T7 · M5 | S13, S17 · History | `GET /rooms/{id}/bill-export` và Canvas | Thành viên tải ảnh khi SETTLING hoặc CLOSED. Đủ món, phí, giảm giá và phần chia. Không lộ dữ liệu chuyển khoản. | 34–35, 63 |

## Hợp đồng bổ sung cần thống nhất ở tuần 1

Các phương thức ở tr. 94, 100–101, 104–109 chưa có đủ đường dẫn tương ứng ở tr. 110–111. Đề xuất giữ các route đã liệt kê và bổ sung sáu thao tác sau.

| Thao tác bổ sung | Quyền và dữ liệu |
|---|---|
| `POST /rooms/{id}/open` | Host, DRAFT, còn hạn. Mở thẳng ORDERING. Tạo poll đi qua UC-07. |
| `POST /rooms/{id}/roll/accept` | Host gửi `dishId` đã quay. Lưu lựa chọn, tránh ghi đè quán của poll đang mở. |
| `PATCH /rooms/{id}/split-policy` | Host sửa chính sách trước SETTLING. Khi quyết toán lưu bản chụp policy thực dùng. |
| `GET /me/payment-profile` | Host lấy thông tin đã che của chính mình cho S14. Xác minh vai trò theo phòng hiện tại. |
| `GET /rooms/{id}/payments` | Host lấy danh sách đối soát S16, gồm cả các khoản chưa được báo. |
| `GET /payments/{id}` | Host hoặc đúng người trả được xem chi tiết và lịch sử của một khoản. |

**Quy ước đề xuất** cho `packages/contracts/src`. Khai báo DTO và mã lỗi theo module, dùng chung `RoomState`, `PaymentStatus` và bản đồ kiểu sự kiện. UUID là chuỗi, thời gian ISO 8601 kèm múi giờ. Giá trị tiền trong JSON là chuỗi số nguyên VND, kể cả `rHost` có dấu. Mã lỗi thống nhất gồm `code`, `message` và `field` nếu lỗi gắn với trường. Server tự suy ra danh tính và quyền từ token.

## Sự kiện Socket.IO

**Mã nguồn hiện tại** đặt tất cả API sau tiền tố `/api`. Dùng `GET /me` để đọc khách hiện tại và các phòng đang tham gia, `GET /dishes` để xem món có thể quay. Truyền `?roomId={id}` khi đọc và lưu hồ sơ nhận tiền. Xóa quán qua `DELETE /me/favorites/{id}`.

UC-16 nhận `POST /payments/{id}/report` với JSON `{}` hoặc multipart có một trường `receipt`. Hỗ trợ JPEG, PNG, WebP tối đa 5 MiB. API trả mã ảnh theo từng lần báo trong `GET /payments/{id}`. Chỉ Host và người trả được gọi `GET /payments/{id}/receipts/{receiptId}`. Ảnh không đi kèm sự kiện Socket.IO hay ảnh hóa đơn chung.

| Phạm vi | Sự kiện theo tr. 111 | Cách cập nhật |
|---|---|---|
| Thành viên phòng | `room.participantJoined`, `room.stateChanged`, `room.cutOffChanged` | Cập nhật thành viên, trạng thái và mốc giờ máy chủ. |
| Thành viên phòng | `order.listUpdated`, `poll.tallyUpdated`, `poll.closed` | Áp dụng thay đổi món, tổng hoặc kết quả phiếu. |
| Thành viên phòng | `settlement.breakdownReady` | Chỉ báo đã có bảng chia. Tải lại bằng API đã kiểm quyền. |
| Host và người trả liên quan | `payment.statusChanged` | Tải lại khoản của mình hoặc danh sách dành cho Host. |
| Đúng người được nhắc | `payment.reminder` | Đưa người trả tới S15. |

Đề xuất thêm `decision.rolled` để mọi người thấy lần quay mới. Khi nhận `room.stateChanged` sang DECIDING, client đọc lại phòng kèm danh sách lựa chọn, link, tổng phiếu và phiếu của mình. Khi kết nối lại, client tải lại dữ liệu theo quyền để bù sự kiện bỏ lỡ.

[Trang đầu](../../README.md) · [Thiết kế backend](../../apps/api/README.md) · [Bản đồ màn hình](../../apps/web/README.md)
