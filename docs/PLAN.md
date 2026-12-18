# Kế hoạch triển khai trong 8 tuần

Theo tr. 2 và 9–14, nhóm gồm **6 người, mỗi người 15–20 giờ mỗi tuần**, làm 4 sprint, mỗi sprint 2 tuần. Dự kiến 90–120 giờ công mỗi tuần cho cả nhóm, bao gồm review, họp, kiểm thử và tài liệu. Tính từ ngày nhóm bắt đầu, chưa ấn định ngày lịch. Các mốc giữ theo báo cáo. Phân bổ từng tuần và công việc mở đầu là đề xuất.

## Phạm vi nghiệm thu

| Mốc | Phạm vi | Điều kiện kết thúc |
|---|---|---|
| Tuần 2 · Thiết kế | Sprint 1 | Chốt ERD, API, wireframe, quyền và backlog. Có CI, staging, thử nghiệm QR và phép chia mẫu. |
| Tuần 4 · Đặt món | Sprint 2 | UC-01–04, 10–12, 18–19, 22. Tạo, vào, thêm món, khóa, mở lại, tổng hợp và lưu hồ sơ nhận tiền chạy được. |
| Tuần 6 · MVP | Sprint 3 | Bổ sung UC-05–09, 13–17, 21. Tổng cộng 21 UC. Trên staging, ít nhất 10 Member cùng tham gia và hoàn tất luồng đến đóng phòng. |
| Tuần 7 · Chốt chức năng | Sprint 4 | Ưu tiên thêm UC-20, 23, 24, 25. UAT lần 1. Cuối tuần khóa phạm vi. |
| Tuần 8 · Bàn giao | Sprint 4 | UAT lần 2, sửa lỗi, kiểm tải, triển khai demo, báo cáo, slide, video và hướng dẫn. |

**Vì sao chọn 21 UC cho MVP?** Trang 9 ghi 17 Must. Bảng tr. 4–5, 16 và phân công tr. 10–12 đưa mở lại, hủy, từ chối thanh toán và hồ sơ nhận tiền vào hai sprint chính. Kế hoạch tính UC-01 đến UC-19 cùng UC-21 và UC-22, tức 21 Must. Bốn Should có mã là UC-20 và UC-23 đến UC-25. Đây là cách diễn giải cần xác nhận khi chốt backlog.

## Đường đi chính và phân công

```text
Guest + phòng → mở đặt → món và tổng hợp → khóa → hóa đơn → chia → VietQR → đối soát → đóng
                  ↑                                        ↑
          Bình chọn quán                           Hồ sơ nhận tiền
```

Cho phép Host mở đặt ngay từ sprint 2 để kiểm tra luồng đặt món. Nhóm bình chọn tích hợp nhánh DECIDING ở sprint 3. Thử trước phép chia và QR trong sprint 1 để kịp xử lý sai khác trước khi chốt API.

| Người | Phần việc chính | Phối hợp |
|---|---|---|
| M1 · PM/BA | Phạm vi, kế hoạch, rủi ro, điều phối UAT và demo | Hỗ trợ M6 viết ca kiểm thử |
| M2 · Phân tích và phát triển | Tiêu chí nghiệm thu, PKG-02, lịch sử và quán yêu thích | Hỗ trợ M5 giao diện bình chọn |
| M3 · Backend lead | Kiến trúc, guest, phòng, Socket.IO, lịch, đối soát | Review chéo với M4 |
| M4 · Backend và dữ liệu | Migration, đơn, hồ sơ, thuật toán chia, VietQR | Review chéo với M3 |
| M5 · Frontend | 18 màn hình, giao diện theo quyền, luồng Host và Member | Phối hợp M2 và M4 cho ảnh hóa đơn |
| M6 · QA và DevOps | CI, môi trường, tự động hóa kiểm thử, tải, phát hành | Hỗ trợ M4 kiểm thử chia tiền |

## Lịch theo tuần

| Tuần | Việc chính và người thực hiện | Phụ thuộc | Kết quả phải trình diễn |
|---|---|---|---|
| T1 | M1–M2 rà soát tài liệu và điểm chưa thống nhất. M3 dựng workspace, auth và mẫu API. M4 chuẩn bị ERD và ví dụ tiền. M5 dựng S01–S04. M6 dựng CI. | Báo cáo, mockup, danh sách UC | Từ bản sao sạch có thể khởi động web, API và PostgreSQL. Công bố hợp đồng tạo và vào phòng. |
| T2 | M3–M4 thử Socket.IO, migration và QR. M2–M5 duyệt hai luồng người dùng. M1 xác nhận backlog. M6 triển khai staging và test mẫu. | DTO, schema và dữ liệu giả T1 | Chạy CI trên PR, đọc lại đúng payload QR thử nghiệm, chia khớp ví dụ tr. 89. Duyệt thiết kế và demo sprint 1. |
| T3 | M3 làm UC-01–03, token, quyền và kênh phòng. M4 hoàn thiện schema món. M5 nối S01–S05. M2 soạn lỗi, M6 kiểm việc vào lại và đổi hạn. | Hợp đồng tạo và vào, migration 001–002 | Host tạo phòng và chia sẻ PIN, URL, QR. Member vào lại không trùng. Hai trình duyệt cùng thấy hạn mới. |
| T4 | M3 làm UC-04, 18, 19. M4 làm UC-10–12, 22. M5 nối S09–S11, S14. M6 thử tranh chấp và restart. M1–M2 cho nhóm dùng thử. | Phòng có thành viên, kênh realtime và hạn máy chủ | Đơn cập nhật trực tiếp, chỉ chủ món được sửa. Khóa đúng hạn, sao chép đơn, mở lại, khóa lại. Thử hủy ở phòng riêng. Demo sprint 2. |
| T5 | M4 làm UC-13–14. M2 làm UC-06, 07, 09. M3 chuẩn bị trạng thái thanh toán và danh sách đối soát. M5 nối S06–S08 và S12–S13. M6 chạy ca chia tiền. | Phòng LOCKED, tổng món, policy và danh sách quán | Chọn quán hoặc mở trực tiếp. Nhập hóa đơn mẫu, trả đúng 3 khoản phải thu. Hóa đơn lỗi không tạo dữ liệu dở dang. |
| T6 | M2 hoàn tất UC-08. M4 hoàn tất UC-15. M3 làm UC-16, 17, 21, 05. M5 nối S15–S16 và hộp thoại. M6 chạy đủ luồng, M1 nghiệm thu MVP. | Payment, hồ sơ nhận, poll, S13 | Ít nhất 10 Member trên staging. Thử hòa phiếu, QR lỗi, từ chối rồi báo lại, tự đóng và miễn khoản còn lại ở phòng khác. Demo sprint 3. |
| T7 | M4 và M5 làm UC-20. M3 làm UC-24. M2 làm UC-23. M5 làm UC-25. M6 chạy hồi quy. M1 tổ chức bữa ăn thử thứ nhất và chốt phạm vi. | MVP ổn định, các API riêng tư đã kiểm tra | Món chung chia đúng từng đồng, nhắc đúng người, xem lại phòng và xuất ảnh không lộ dữ liệu riêng. Ghi rõ phần hoãn nếu có. |
| T8 | Cả nhóm sửa lỗi. M1–M2 tổ chức bữa ăn thử thứ hai, hoàn tất báo cáo và slide. M3–M6 triển khai, thử tải và phục hồi. M4–M5 làm video, hướng dẫn. | Bản đóng băng T7, danh sách lỗi UAT | Dựng lại bản demo từ tag và dữ liệu mẫu. Chạy toàn bộ kịch bản, bàn giao URL, hướng dẫn, bằng chứng kiểm thử và tài liệu. |

## Hai ngày đầu tiên

Các việc dưới đây có thể mở song song. Tách phần còn lại trong bảng tuần thành task tối đa hai ngày, mỗi task có một người phụ trách, hạn, mức ưu tiên, UC liên quan và điều kiện đạt.

| Task | Chủ trì | Hạn | Đầu ra kiểm tra được |
|---|---|---|---|
| LS-01 | M1 | Ngày 1 | Chốt cách đếm 21 + 4 và ưu tiên nếu trễ. Kiểm tra dữ liệu khảo sát 10–15 người đã có theo tr. 10, bổ sung nếu thiếu. |
| LS-02 | M2 | Ngày 2 | Ghi ma trận vai trò và trạng thái, chốt trường hợp hòa, thiếu hồ sơ và quyền xem tổng hợp. Mỗi quyết định có ca đúng và sai. |
| LS-03 | M3 | Ngày 2 | Dựng workspace, web và API mẫu, hợp đồng `POST /rooms`, `POST /rooms/join`, `GET /rooms/{id}` cùng sự kiện vào phòng. |
| LS-04 | M4 | Ngày 2 | Dựng PostgreSQL, chạy migration 001–002 và kiểm tra tạo trùng participant bị chặn. Chuẩn bị bộ dữ liệu tr. 89. |
| LS-05 | M5 | Ngày 2 | Chạy giao diện S01–S04 với dữ liệu giả. Kiểm tên trống, PIN hết hạn và cách chia sẻ link trên điện thoại. |
| LS-06 | M6 | Ngày 2 | CI có kiểm kiểu, lint, test và build. Chuẩn bị hai trình duyệt, đồng hồ giả và kịch bản kiểm thử quyền. |

## Quyết định cần ghi vào backlog

| Vấn đề và nguồn | Phương án đề xuất để có thể bắt đầu | Chốt trước |
|---|---|---|
| Đăng nhập lần đầu, tr. 18–19, 78, 110 | Cho phép tên hiển thị khi tạo hoặc vào lần đầu, cấp token một lần. Các lần sau khôi phục từ token. | T2 · M3 |
| Hợp đồng lớp và API, tr. 94, 104–111 | Bổ sung sáu thao tác được đánh dấu trong ma trận API, gồm mở phòng, nhận kết quả quay, sửa policy và ba API đọc. | T2 · M3 |
| Tạo poll và hạn chốt, tr. 24–25, 72, 116 | Một poll mỗi phòng. DRAFT chuyển DECIDING ngay khi tạo poll. Yêu cầu giờ hiện tại < hạn phiếu < hạn món, kiểm cả khi đổi hạn. Hòa khi đóng tay cho Host chọn hoặc bốc thăm. Khi hết hạn, bốc thăm giữa các quán đồng hạng, kể cả khi chưa có phiếu. | T2 · M2 |
| Tổng hợp đơn, tr. 27, 83, 111, 133 | API ghi members, đặc tả ghi Host, UI mô tả LOCKED. Chọn Host xem nháp lúc ORDERING và sao chép lúc LOCKED. Nhóm tên và ghi chú, cộng giá theo dòng. | T3 · M2 |
| Quyết toán và số dư, tr. 28–29, 57, 85–89, 108 | Ưu tiên kiểm trước khi ghi và giao dịch nguyên tử. Chốt quy ước tổng món bằng 0, phần âm, tắt làm tròn và không có khoản thu theo các ca †. | T2 · M4 |
| QR khi thiếu hồ sơ, tr. 30, 59, 91 | Chỉ hiện thông tin tài khoản nếu có dữ liệu. Khi thiếu, nhắc Host cập nhật S14 rồi tải lại S15. | T4 · M4 |
| Đính kèm biên lai, tr. 31–32, 108, 118–119 | Đã triển khai theo UC-16 và UC-21. Cho phép gửi hoặc báo lại có/không có ảnh. Chỉ Host và người trả xem được. Cần chốt thời hạn lưu trước khi dùng dữ liệu thật. | T5 · M1 |
| Lịch nhắc, tr. 34, 62, 110, 119 | Chỉ nhắc UNPAID, DISPUTED và lưu lần nhắc gần nhất. Khôi phục job sau restart, dừng khi đóng. | T6 · M3 |

## Kiểm thử và phát hành

| Kiểm tra | Cách nghiệm thu | Thời điểm |
|---|---|---|
| Quy tắc và tiền | Duyệt mọi cạnh hợp lệ và không hợp lệ của hai máy trạng thái. Chạy 22 ca chia tiền trước MVP, chạy đủ 25 ca khi thêm món chung. Thử voucher vượt tổng và gửi hóa đơn hai lần. | T2–T7 |
| Đồng thời | Tạo yêu cầu trước, đúng và sau hạn. Cho thao tác khóa trùng với sửa món, mở lại trùng lịch cũ, hai xác nhận cuối cùng chạy cùng lúc. Kiểm tra dữ liệu và log chỉ ghi đúng một lần. | T4–T8 |
| Phục hồi | Tắt server qua mốc chốt rồi khởi động lại. Phòng phải khóa, không nhận đơn muộn. Ngắt WebSocket, thử polling và đồng bộ lại sau kết nối. | T4–T8 |
| Riêng tư | Thử Member sửa hóa đơn, sửa món người khác, lấy khoản của người khác, người ngoài vào kênh phòng. Kiểm tra cả REST, sự kiện và ảnh xuất. | T3–T8 |
| MVP | Trên staging, ≥ 10 Member cùng tham gia luồng đầy đủ. Tất cả test chia và trạng thái đạt, không còn lỗi nghiêm trọng. | Cuối T6 |
| Hiệu năng và giao diện | Với 30 người đồng thời, đo từ lúc server chấp nhận đến khi mọi client cập nhật món, phiếu và trạng thái trong ≤ 2 giây. Truy vấn tra phòng, tổng hợp món và thanh toán dưới 1 giây. Thử bốn hành động chính trên điện thoại trong ≤ 3 chạm. | Đo sớm T4, kiểm đủ T6–T8 |
| UAT | Hai bữa ăn thật, ghi thời gian vào phòng, lỗi đặt món, chênh tiền, lỗi QR và phản hồi. Lần hai thử lại từng lỗi của lần một. | Cuối T7 và giữa T8 |

**Điều kiện hoàn thành từng việc** theo tr. 9–14. Ít nhất một người review PR, có kiểm thử tự động liên quan, chạy trên staging và cập nhật tài liệu. Mỗi sprint có demo và họp rút kinh nghiệm. M1 theo dõi tiến độ, lỗi và rủi ro hàng tuần.

**Đề xuất phát hành** dùng Docker cho môi trường cục bộ. CI kiểm tra kiểu, lint, unit test, migration trên PostgreSQL trống, kiểm thử tích hợp và build. Triển khai web, API có HTTPS và PostgreSQL trên staging. Chạy kiểm thử nhanh, sao lưu trước migration và giữ bản build trước để quay lại khi lỗi. Tách cấu hình dev, staging và demo, không lưu bí mật trong repository.

**Khi trễ mốc tuần 4**, ưu tiên khôi phục luồng đặt món xuyên hệ thống. Theo tr. 12, lần lượt hoãn hạn mức cá nhân, nhãn ăn kiêng, xuất ảnh và lịch sử. Hai mục đầu là Should chưa có UC và schema đầy đủ. Kế hoạch chỉ đưa vào khi còn sức triển khai. Bảo vệ các tính năng Must và thời gian UAT.

[Trang đầu](../README.md) · [Tra cứu 25 UC](../packages/contracts/README.md) · [Bộ ca chia tiền](../tests/SPLIT-CASES.md)
