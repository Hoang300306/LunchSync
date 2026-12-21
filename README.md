# LunchSync · Đặt món và chia hóa đơn

Cả nhóm bình chọn quán, ghi món và theo dõi tiền ăn trong cùng một phòng. Chủ phòng nhập hóa đơn thực tế, từng người xem khoản của mình và báo đã chuyển. Chủ phòng kiểm tra tiền về rồi xác nhận.

[Thử ngay (2 cửa sổ hoặc điện thoại qua QR)](docs/DEMO.md) · [Hướng dẫn cài đặt](docs/RUNBOOK.md) · [Kiến trúc](ARCHITECTURE.md) · [Kiểm thử tự động](https://github.com/Hoang300306/LunchSync/actions)

![Trang chủ LunchSync với nút tạo phòng và ô nhập mã phòng](docs/demo/home.png)

## Chạy thử trên máy

**Windows có Docker Desktop** · [Tải mã nguồn ZIP](https://github.com/Hoang300306/LunchSync/archive/refs/heads/main.zip), giải nén, mở Docker Desktop rồi nhấp đúp `Start-LunchSync-Docker.cmd`. Hoặc dùng PowerShell nếu đã cài Git.

```powershell
git clone https://github.com/Hoang300306/LunchSync.git
cd LunchSync
.\Start-LunchSync-Docker.cmd
```

Khi ứng dụng sẵn sàng, mở [http://localhost:8080/](http://localhost:8080/). Lần đầu cần mạng để dựng ứng dụng. Giữ lại `.env` vì tệp này chứa mật khẩu cho PostgreSQL trên máy. Dừng bằng `docker compose stop`. Sau khi cập nhật mã nguồn, chạy `docker compose up --build -d --wait`.

**Nếu dùng Node.js 24** · Chạy `Start-LunchSync.cmd` trên Windows hoặc làm theo [hướng dẫn đa nền tảng](docs/RUNBOOK.md). Bản này dùng [http://127.0.0.1:3000/](http://127.0.0.1:3000/) và có dữ liệu riêng.

Mỗi người tự cài sẽ có một máy chủ riêng. Để thử hai người trên cùng máy, dùng hai hồ sơ trình duyệt. Để người khác dùng điện thoại (kể cả 4G) quét mã QR mời vào phòng miễn phí mà không cần thuê server, làm theo [hướng dẫn mở link tạm bằng Cloudflare Tunnel](docs/DEMO.md#chạy-demo-với-điện-thoại-thật-cloudflare-tunnel-miễn-phí). Kho GitHub này cung cấp mã nguồn, ảnh và kịch bản thử. Tệp `index.html` ở thư mục gốc là tài liệu thiết kế.

## Một bữa trưa mẫu

Minh tạo phòng và An tham gia bằng mã 6 ký tự. An chọn quán, sau đó thêm phần gà nướng **81.000 đồng** chia cho hai người. Trước khi chốt, mỗi người tạm tính 40.500 đồng.

| Bảng món của chủ phòng | Hóa đơn sau khi chia |
| --- | --- |
| [![Bảng món gồm gà nướng ít cay](docs/demo/order.png)](docs/demo/order.png) | [![Chênh lệch làm tròn được tính vào phần của chủ phòng](docs/demo/split.png)](docs/demo/split.png) |

Theo chính sách làm tròn mặc định, An chuyển **41.000 đồng**. Minh chịu **40.000 đồng** sau khi nhận chênh lệch −1.000 đồng. Tổng hai phần bằng đúng hóa đơn.

<details>
<summary>Xem trải nghiệm của thành viên trên điện thoại</summary>

<p align="center">
  <img src="docs/demo/poll-mobile.png" width="315" alt="Thành viên chọn Bếp Xanh và thấy số phiếu" />
  <img src="docs/demo/split-mobile.png" width="315" alt="Thành viên thấy khoản 41.000 đồng và chênh lệch của chủ phòng" />
</p>

</details>

[Xem từng bước từ lúc tạo phòng đến khi đóng phòng](docs/DEMO.md). Mã phòng trong ảnh đã hết hiệu lực. Khi thử, dùng thông tin giả, không chuyển tiền thật. LunchSync không kết nối ngân hàng để xác nhận giao dịch.

## Dành cho nhóm phát triển

| Thành phần | Công nghệ và tài liệu |
| --- | --- |
| Web | [React, Vite, Tailwind CSS](apps/web/README.md) |
| API và đồng bộ | [NestJS, Socket.IO](apps/api/README.md) · [Kiểu dữ liệu và 25 use case](packages/contracts/README.md) |
| Dữ liệu | [PostgreSQL 17, PGlite, 10 migration](database/README.md) |
| Kiểm thử | [Các trường hợp chia tiền](tests/SPLIT-CASES.md) · [Nghiệm thu](tests/uat/README.md) · [Kiểm thử trình duyệt](tests/e2e/meal.spec.ts) |
| Thiết kế | [Cấu trúc dự án](ARCHITECTURE.md) · [Kế hoạch triển khai](docs/PLAN.md) |

Dùng Node.js 24 và pnpm 11.25.0. Chạy các lệnh sau ở thư mục gốc. Khi dùng `pnpm dev`, mở [http://localhost:5173/](http://localhost:5173/).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Các lệnh chạy bộ test, cấu hình PostgreSQL thử riêng và cách kiểm tra qua Nginx được ghi trong [hướng dẫn vận hành](docs/RUNBOOK.md). Nếu có bản báo cáo môn học, đặt `LunchSync_Final_Report.pdf` bên ngoài, cùng cấp với thư mục dự án, để dùng liên kết tra trang trong `index.html`.
