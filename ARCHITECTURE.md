# Kiến trúc và phạm vi LunchSync

[Trang chủ](README.md) · [Kế hoạch 8 tuần](docs/PLAN.md) · [25 use case](packages/contracts/README.md) · [Giao diện](apps/web/README.md) · [Backend](apps/api/README.md) · [Cơ sở dữ liệu](database/README.md)

## Phạm vi và cách đọc

Căn cứ vào báo cáo cuối kỳ `LunchSync_Final_Report.pdf` (lưu riêng ngoài kho mã nguồn), nhất là tr. 4–17, 64–74, 103–120 và 121–136. Số trang trong bộ tài liệu là **trang in**. Cộng 3 để tra số trang của trình đọc PDF. Ví dụ, thuật toán tr. 89 nằm ở trang PDF 92.

Mã nguồn hiện có React, NestJS, bộ hợp đồng TypeScript, 10 migration SQL và kiểm thử tự động. Bản HTML ở thư mục gốc lưu kế hoạch ban đầu. Ứng dụng chạy qua máy chủ. Các quyết định khi viết mã và giới hạn bản thử được cập nhật ở [hướng dẫn chạy](docs/RUNBOOK.md).

- **Theo thiết kế** ở tr. 65–71, dùng MVC phân lớp, tách dịch vụ tính tiền và ba hệ thống con. React SPA + Tailwind CSS phục vụ điện thoại và máy tính. NestJS chạy REST, Socket.IO và tác vụ theo giờ. PostgreSQL giữ dữ liệu và hạn chốt.
- **Đề xuất triển khai** là một monorepo TypeScript dùng pnpm workspaces, Vite cho web và một ứng dụng NestJS chia module theo nghiệp vụ. Cả hai dùng chung kiểu dữ liệu API và sự kiện. Có thể cập nhật hợp đồng, client và server trong cùng một pull request.
- **Giới hạn sản phẩm** theo tr. 1–2, 7 và 137–138. Guest dùng tên hiển thị và token trình duyệt. Host đặt thực phẩm trên ứng dụng bên ngoài và tự kiểm tra tiền về. LunchSync không tự đặt hàng, giữ tiền hay thu mật khẩu ngân hàng. OCR, bot, sổ nợ liên phòng, ứng dụng native và danh mục nhà hàng đầy đủ nằm ngoài đợt này.

## Cây thư mục

```text
LunchSync/
├── apps/
│   ├── web/src/                     React + Tailwind
│   │   ├── app/                     Router, layout, khởi tạo guest
│   │   ├── features/
│   │   │   ├── session/             Tạo, vào, quản lý phòng
│   │   │   ├── decision/            Quay món, bình chọn
│   │   │   ├── order/               Bảng món, form, bản tổng hợp
│   │   │   ├── billing/             Hóa đơn, QR, đối soát
│   │   │   └── support/             Lịch sử, yêu thích, xuất ảnh
│   │   └── shared/                  ui/, api/, realtime/
│   └── api/src/                     NestJS
│       ├── modules/
│       │   ├── session/             Room, Session, Guest, Participant
│       │   ├── decision/            Decision, Poll
│       │   ├── order/               Order
│       │   ├── billing/             Settlement, Payment, Reconciliation
│       │   └── support/             History, Reminder
│       ├── domain/split/            Calculator, Strategy, RoundingPolicy
│       ├── subsystems/              qr/, scheduler/, realtime/
│       └── common/                  auth/, persistence/
├── packages/contracts/src/          DTO, mã lỗi, trạng thái, tên sự kiện
├── database/                        migrations/, seeds/
├── tests/                           e2e/, concurrency/, uat/, SPLIT-CASES.md
├── infra/                           docker/, deploy/
└── docs/                            PLAN.md
```

## Ranh giới trách nhiệm

```text
React View ── HTTPS / JSON ──► NestJS Controller ──► Nghiệp vụ ──► Model / Repository ──► PostgreSQL
                                                       ├──────► SplitCalculator
                                                       ├──────► IQRService
                                                       ├──────► ISessionScheduler
React View ◄── Socket.IO ───── IRealtimeGateway ◄────────┘
```

| Gói nghiệp vụ | Module | Use case | Đầu ra chính | Chủ trì |
|---|---|---|---|---|
| PKG-01 | `session` | 01–05, 18, 19 | Phòng, quyền Host, thời hạn và chuyển trạng thái | M3 |
| PKG-02 | `decision` | 06–09 | Lựa chọn món hoặc quán và kết quả bỏ phiếu | M2 |
| PKG-03 | `order` | 10–12, 20 | Món, ghi chú, tổng tiền món của từng người | M4 |
| PKG-04 | `billing` | 13–17, 21, 22 | Hóa đơn, phần chia, VietQR và sổ đối soát | M4 + M3 |
| PKG-05 | `support` | 23–25 | Lịch sử, nhắc nợ riêng tư và ảnh hóa đơn | M2 + M3 + M5 |

**Cách phân biệt hai loại gói** ở tr. 16 và 68–69. Năm PKG mô tả nghiệp vụ. Trong mỗi module, lớp View ở web, Controller và Model ở API. PKG-05 dùng dữ liệu có sẵn của phòng, quán và thanh toán. Bộ tính tiền, bộ hẹn giờ, QR và kênh thời gian thực có thể kiểm thử độc lập.

**Ví dụ UC-13 và UC-14** đi từ `SettlementForm` qua `POST /rooms/{id}/settlement` đến `SettlementController`. Dịch vụ lấy tổng món theo người từ `order`, gọi `SplitCalculator`, ghi hóa đơn và các khoản phải thu cùng trạng thái phòng trong một giao dịch. Sau khi giao dịch thành công, web nhận `settlement.breakdownReady` và tải bảng chia. Chi tiết đối soát được gửi riêng.

## Thứ tự triển khai theo kế hoạch ban đầu

1. M1 và M2 chốt danh sách Must, vai trò và các quyết định còn mở trong [kế hoạch](docs/PLAN.md). M3 và M4 chốt [hợp đồng](packages/contracts/README.md) cùng [thứ tự migration](database/README.md).
2. M3 dựng workspace và luồng tạo phòng. M5 dựng giao diện từ mock theo cùng DTO. M4 thử tính tiền với ví dụ tr. 89 và thử VietQR. M6 thiết lập CI, staging và kiểm thử quyền.
3. Tích hợp sớm một đường đi xuyên hệ thống. Host tạo phòng, Member vào bằng PIN, thêm món, Host thấy thay đổi trên trình duyệt khác, máy chủ tự khóa khi hết giờ. Ổn định đường đi này trước khi nối thanh toán.
