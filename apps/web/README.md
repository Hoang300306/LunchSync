# LunchSync Web

Ứng dụng React SPA dùng TypeScript và Tailwind CSS. Ưu tiên màn hình điện thoại, mỗi trạng thái có một hành động chính. API quyết định quyền, thời hạn và số tiền.

## Chạy giao diện

Từ gốc workspace LunchSync, chạy `pnpm dev` để khởi động API và web. Mở `http://localhost:5173`. Vite chuyển các yêu cầu `/api` và `/socket.io` tới backend. Có thể chọn backend khác qua `API_TARGET`. Để kiểm thử hai vai trò, mở một cửa sổ ẩn danh hoặc dùng hồ sơ trình duyệt thứ hai. Các tab cùng hồ sơ dùng chung cookie.

- `pnpm --filter @lunchsync/web typecheck` kiểm tra TypeScript.
- `pnpm --filter @lunchsync/web build` tạo bản tĩnh ở `apps/web/dist/`.
- Khi triển khai, máy chủ web cần phục vụ `index.html` cho URL nội bộ như `/join/:pin`, chuyển tiếp API và Socket.IO trên cùng tên miền, hỗ trợ WebSocket và HTTPS. QR mời phòng dùng tên miền đang mở. Muốn điện thoại quét được, mở web qua địa chỉ điện thoại truy cập được.

## Cấu trúc mã nguồn

```text
apps/web/src/
├── app/                 Router, khởi tạo phiên khách, bố cục trang và phòng
├── features/
│   ├── session/         Tạo, tham gia, cài đặt và vòng đời phòng
│   ├── decision/        Gợi ý món, bình chọn và liên kết thực đơn
│   ├── order/           Bảng món, thêm, sửa, chia món và tổng hợp
│   ├── billing/         Hóa đơn, phần chia, VietQR và đối soát
│   └── support/         Lịch sử, quán yêu thích, nhắc trả và xuất ảnh
└── shared/
    ├── ui/              Hộp thoại xác nhận, hiển thị lỗi và định dạng VND
    ├── api/             HTTP client, nhận dạng khách và xử lý lỗi API
    └── realtime/        Kết nối Socket.IO, đăng ký kênh và đồng bộ lại
```

Mỗi tính năng giữ trang, thành phần giao diện, hàm gọi API và kiểm thử cạnh nhau. `app/` ghép các tính năng theo luồng sử dụng. `shared/` dùng chung cho mọi tính năng.

## Ánh xạ 18 màn hình và 24 lớp View

Các đường dẫn là đề xuất cho trình duyệt. Đường dẫn bắt đầu bằng `./` nằm dưới `/rooms/:roomId`. PIN chỉ dùng để vào phòng. Host cũng có các quyền của Member trong phòng đó.

| Màn hình | Đường dẫn hoặc vị trí | Lớp View trong báo cáo | Vai trò và điều kiện | Use case |
|---|---|---|---|---|
| S01 Trang chủ | `/` | `V_Homepage` | Khách mới hoặc quay lại | UC-01, UC-02, UC-23 |
| S02 Tạo phòng | `/rooms/new` | `V_CreateRoomForm` | Người tạo trở thành Host | UC-01, UC-03 |
| S03 Vào phòng | `/join/:pin`, hộp thoại nhập tên | `V_JoinRoomForm`, `V_DisplayNameDialog` | Khách mở link, quét QR mời hoặc nhập PIN | UC-02 |
| S04 Phòng | `/rooms/:roomId` | `V_RoomView` | Member xem hạn và người tham gia. Host mở, khóa, hủy hoặc đóng | UC-01, UC-02, UC-04, UC-05, UC-19 |
| S05 Cài đặt và mở lại | `./settings`, hộp thoại mở lại | `V_RoomSettingsView`, `V_ReopenModal` | Host đổi hạn trước khóa, mở lại khi LOCKED và chưa nhập hóa đơn | UC-03, UC-18 |
| S06 Gợi ý món | `./decision` | `V_DecisionView` | Member quay món, Host chấp nhận hoặc tạo bình chọn khi được phép | UC-06, UC-07 |
| S07 Tạo bình chọn | `./poll/new` | `V_PollForm` | Host chọn ít nhất hai quán khi DRAFT hoặc DECIDING | UC-07, UC-23 |
| S08 Bỏ phiếu | `./poll`, mở thực đơn ngoài ứng dụng | `V_PollView`, `V_ExternalMenuLauncher` | Member xem quán, đổi phiếu khi còn hạn. Host chốt và xử lý hòa | UC-08, UC-09 |
| S09 Bảng món | `./orders` | `V_OrderBoardView` | Member xem danh sách và tổng từng người | UC-10, UC-11 |
| S10 Nhập món | Hộp thoại trên S09 | `V_OrderItemForm` | Member thêm món, chọn người chia, chỉ sửa hoặc xóa món của mình trước hạn | UC-10, UC-11, UC-20 |
| S11 Tổng hợp đơn | `./summary` | `V_OrderSummaryView` | Host xem nháp khi ORDERING, sao chép khi LOCKED và có món | UC-12 |
| S12 Nhập hóa đơn | `./settlement` | `V_SettlementForm` | Host nhập số thực tế khi LOCKED và chưa quyết toán | UC-13 |
| S13 Bảng chia tiền | `./bill` | `V_BillBreakdownView` | Member xem phần chia khi SETTLING hoặc xem lại qua lịch sử, có thể xuất ảnh | UC-14, UC-25 |
| S14 Tài khoản nhận | `./payment-profile` | `V_PaymentProfileForm` | Host cập nhật tài khoản, che một phần số khi xem | UC-22 |
| S15 Khoản của tôi | `./my-payment`, mở từ thông báo riêng | `V_MyPaymentView` | Chỉ người có khoản phải trả khi SETTLING | UC-15, UC-16, UC-24 |
| S16 Đối soát | `./reconciliation`, hộp thoại từ chối | `V_ReconciliationView`, `V_RejectReasonDialog` | Host xác nhận hoặc nhập lý do từ chối khoản đã báo | UC-17, UC-21, UC-05 |
| S17 Lịch sử và yêu thích | `/history`, xuất ảnh dùng chung với S13 | `V_HistoryView`, `V_BillImageExporter` | Khách xem phòng đã đóng của mình, lưu quán để chọn ở S07 | UC-23, UC-25 |
| S18 Xác nhận và lỗi | Hộp thoại hoặc lỗi ngay tại màn hiện hành | `V_ConfirmationDialog`, `V_ErrorDisplay` | Host xác nhận hủy hoặc miễn phần còn thiếu. Mọi người nhận lỗi theo thao tác | UC-05, UC-19 và các lỗi chung |

## Luồng điều hướng

- **Host** đi từ S01 → S02 → S04. Mở đặt món trực tiếp hoặc qua S06–S08. Sau S09, khóa phòng → S11 → đặt bên ngoài → S12 → S13 → S16. Nếu cần sửa đơn trước quyết toán, dùng S05 để mở lại và đặt hạn mới.
- **Đóng phòng** tự động sau khi xác nhận đủ tiền. Nếu đóng sớm, S18 liệt kê mọi khoản chưa đối soát để Host xác nhận miễn phần còn lại. Hủy chỉ áp dụng trước SETTLING.
- **Member** vào S03 → S04, bỏ phiếu nếu có, đặt qua S09 → S10. Khi có hóa đơn, mở S13 và chuyển sang S15 nếu có khoản phải trả. Ẩn lối vào S15 nếu không có khoản. Truy cập trực tiếp vẫn phải kiểm tra quyền.
- **Chuyển khoản** tại S15 dùng VietQR. Khi dịch vụ QR lỗi và đã có hồ sơ, hiện tài khoản, số tiền, nội dung chuyển khoản bằng chữ. Nếu thiếu hồ sơ, hiện chờ Host bổ sung ở S14. Chỉ cho báo đã chuyển khi UNPAID hoặc DISPUTED. Hiện lý do khi bị từ chối để Member kiểm tra và báo lại. Mỗi lần báo có thể kèm một biên lai JPEG, PNG hoặc WebP tối đa 5 MB. Chỉ người trả và Host được mở lại ảnh từ lịch sử chuyển tiền.
- **Phần thực tế của Host** tại S13 và trên ảnh hóa đơn đã tính chênh lệch làm tròn có dấu. Khi số này âm, giao diện hiển thị rõ số tiền Host sẽ thu dư.
- **Quay món** tại S06: máy chủ chọn món rồi trả về, giao diện chạy băng cuộn kiểu mở hộp (đường cong giảm tốc `1-(1-p)^friction` như bản tham chiếu CS2: ban đầu ~16 ô/giây, sau đó chậm dần) và dừng đúng món đó. Bộ lọc “Nhóm món” là các viên pill bật/tắt được nhiều nhóm (nút “Bỏ chọn tất cả”/“Chọn tất cả” ở bên phải hàng tiêu đề; bấm phần “· N món” để xem danh sách món của nhóm); các danh sách chọn dùng dropdown tùy biến bo tròn. Âm thanh lấy từ hai mẫu trong `features/decision/sounds/` (cắt từ bản ghi tham chiếu của nhóm): mỗi ô đi qua vạch phát một cụm 4 tiếng “tạch” nên đoạn đầu nghe liên tục như bản ghi, đoạn cuối chậm thì tách thành từng cụm; tiếng trúng món ngân hết đuôi; nếu không giải mã được thì tự tổng hợp bằng Web Audio. Sau khi dừng, lớp phủ hiện tên món kèm liên kết tìm quán trên Google Maps, GrabFood và ShopeeFood; ShopeeFood mở bảng chọn khu vực giao hàng (lưu trong trình duyệt) rồi dẫn tới `shopeefood.vn/<khu-vực>/danh-sach-dia-diem-giao-tan-noi?q=<món>`; Host có thể chọn luôn món đó. Trong hộp kết quả có nút **Lịch sử quay (N)** ở góc trái (mở popup các lượt quay của cả phòng, mới nhất trước, kèm “Lần N”), dòng thông báo ai vừa quay ra món gì (hoặc “Bạn vừa quay · Lần N”), và nút bật/tắt tiếng dạng icon ở góc phải; sau lượt đầu nút quay đổi thành “Quay lần nữa”. Lượt quay chỉ được công bố cho cả phòng khi người quay cuộn xong hoặc bấm bỏ qua (`POST /rooms/{id}/roll/reveal`); lịch sử giữ 50 mục gần nhất, số trên nút vẫn tăng theo tổng số lượt. Có nút tắt tiếng lưu theo trình duyệt; khi `prefers-reduced-motion` bật thì bỏ băng cuộn và hiện kết quả ngay.

## Đồng bộ dữ liệu và quyền riêng tư

- Tải dữ liệu ban đầu bằng REST, tách cache theo khách, phòng và tài nguyên. Khi đổi phòng hoặc danh tính, hủy đăng ký kênh cũ và xóa dữ liệu riêng liên quan.
- Khi nhận sự kiện phòng, cập nhật phần thay đổi hoặc tải lại dữ liệu liên quan. Nếu WebSocket gián đoạn, dùng HTTP polling. Sau khi kết nối lại, tải lại trạng thái phòng, phiếu, món và khoản được phép xem. Ngừng chỉnh sửa ngay khi khóa hoặc hết hạn, kể cả khi đang mở S10.
- Chỉ Host và người trả tương ứng được xem trạng thái thanh toán, lịch sử và lý do từ chối. Tin nhắc chỉ gửi người cần trả. Tạo ảnh từ dữ liệu chia tiền, loại tài khoản, QR, mã chuyển khoản và trạng thái riêng tư.

## Kiểm thử trên điện thoại

Đề xuất đếm số lần chạm điều hướng và xác nhận riêng với thao tác nhập liệu. Ghi cả hai khi thử với người mới. Đặt mục tiêu tối đa ba chạm cho từng hành động chính.

| Hành động | Điểm bắt đầu và thao tác cần thử | Kết quả |
|---|---|---|
| Vào phòng | Mở link → nhập tên lần đầu → chọn Vào phòng | S04 hiển thị đúng phòng, vào lại không tạo thành viên trùng |
| Thêm món | S04 → Bảng món → Thêm món → Lưu | S09 cập nhật trên thiết bị khác trong 2 giây với 30 người đồng thời |
| Xem QR | S04 → Khoản của tôi | S15 hiện đúng số tiền và nội dung, kiểm tra thêm hai trường hợp thiếu hồ sơ và lỗi QR |
| Báo đã chuyển | S15 → Đã chuyển khoản | Hiện REPORTED_PAID, Host thấy thay đổi ở S16, Member khác không nhận trạng thái |

Nguồn đối chiếu theo số trang in của `LunchSync_Final_Report.pdf` gồm UC ở tr. 18–35, yêu cầu phi chức năng ở tr. 64, quyền và trạng thái ở tr. 72–74, lớp View ở tr. 91–103, API và sự kiện ở tr. 110–111, mẫu màn hình và luồng ở tr. 121–136. Quyền xem nháp S11, cách xử lý thiếu hồ sơ S15 và cách đếm thao tác là đề xuất triển khai.
