# Chạy thử và kiểm tra LunchSync

## Bản chạy trên một máy

Mở [Start-LunchSync.cmd](../Start-LunchSync.cmd) trong Windows hoặc chạy các lệnh sau từ thư mục gốc của ứng dụng với Node.js 24 và pnpm 11.25.0.

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

- Sau khi có dòng thông báo sẵn sàng, mở [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Kiểm tra API tại [health](http://127.0.0.1:3000/api/health). Lần khởi động đầu cần tạo cơ sở dữ liệu. Nếu địa chỉ đang hoạt động, chỉ cần mở lại trình duyệt.
- Tệp CMD dùng bản build sẵn nếu còn mới; khi mã nguồn mới hơn `dist` (hoặc chưa có build), CMD tự chạy `pnpm build` trước khi khởi động. Để phát triển, chạy `pnpm dev` và mở [http://localhost:5173/](http://localhost:5173/). Sau khi thay đổi `packages/contracts`, chạy `pnpm contracts` và khởi động lại API.
- Không cấu hình `DATABASE_URL` thì API dùng PostgreSQL nhúng qua PGlite, lưu tại `.data/lunchsync`. Chỉ chạy một API trên một thư mục PGlite. Đặt `PGLITE_DIR` thành một thư mục mới để thử với dữ liệu riêng. Chỉ dùng `memory://` nếu chấp nhận mất dữ liệu khi dừng.
- Mỗi hồ sơ trình duyệt có danh tính riêng qua cookie. Mở một cửa sổ thường và một cửa sổ ẩn danh để mô phỏng hai người. Các tab cùng hồ sơ chia sẻ danh tính. Xóa cookie có thể làm mất quyền truy cập phòng cũ.
- Mã QR mời chứa URL đang dùng. Địa chỉ loopback trên máy tính chỉ dùng thử trên máy đó. Muốn mời từ điện thoại, dùng môi trường HTTPS mà các thiết bị đều truy cập được.

## PostgreSQL và Docker

1. Trên Windows, mở Docker Desktop, đợi Linux Engine sẵn sàng và chạy [Start-LunchSync-Docker.cmd](../Start-LunchSync-Docker.cmd). Lần đầu, nếu chưa có tệp `.env` và volume của dự án, tệp CMD sẽ tạo mật khẩu riêng. Nếu chạy thủ công, sao chép `.env.example` thành `.env` khi chưa có tệp này, đặt `POSTGRES_PASSWORD` thành chuỗi chữ và số ngẫu nhiên dài rồi chạy `docker compose up --build -d --wait`. Giữ tệp này riêng, ngoài Git và ZIP. Nếu đã có volume, hãy dùng lại tệp `.env` cũ.
2. Mở đúng [http://localhost:8080/](http://localhost:8080/) và kiểm tra [API qua Nginx](http://localhost:8080/api/health). Dùng địa chỉ trùng `PUBLIC_ORIGIN` vì các yêu cầu ghi và kết nối thời gian thực phụ thuộc vào origin. Khi đổi `WEB_PORT`, cập nhật cả `PUBLIC_ORIGIN`. PostgreSQL nghe trên `127.0.0.1:5434`. Dữ liệu ở volume `lunchsync_lunchsync-db`, độc lập với bản PGlite cổng 3000. Dừng bằng `docker compose stop`. Chạy lại tệp CMD khi cần. Sau khi sửa mã nguồn, chạy `docker compose up --build -d --wait` để dựng lại image.
3. Nếu dùng PostgreSQL có sẵn, tạo một database trống dành riêng cho ứng dụng. Đặt `DATABASE_URL` trong shell chạy API. Các biến trong `.env` dành cho Compose. API đọc biến môi trường của tiến trình. Dùng URL đúng quyền tạo bảng, index, hàm và trigger ở lần chạy migration.
4. Khi API khởi động, chín migration và danh mục món được áp dụng tự động. Có 16 bảng thiết kế, một bảng biên lai tùy chọn và bảng lịch sử quay. Không sửa migration đã chạy. Tạo tệp đánh số tiếp theo khi thay đổi lược đồ.

## Kiểm thử có thể chạy lại

```powershell
pnpm lint
pnpm typecheck
pnpm build
pnpm test
$env:PW_CHANNEL = 'chrome'
pnpm test:e2e
```

Dùng Chrome đã cài như trên hoặc bỏ biến `PW_CHANNEL` rồi cài Chromium bằng `pnpm exec playwright install chromium`. E2E khởi động máy chủ thử tại `127.0.0.1:3199` và dùng bản web trong `apps/web/dist`. Thử bằng dữ liệu giả. Nếu đặt `TEST_DATABASE_URL`, dùng database thử riêng vì E2E tạo phòng và dữ liệu mẫu trong đó. Không trỏ biến này đến môi trường thật.

| Phạm vi | Bằng chứng trong mã |
|---|---|
| Quy tắc tiền | `apps/api/src/domain/split/index.test.ts` kiểm 25 ca của kế hoạch cùng trường hợp biên. |
| Vòng đời | `modules/session/state.test.ts` duyệt 49 cặp trạng thái phòng và 16 cặp thanh toán. |
| PostgreSQL | `common/persistence/database.test.ts` kiểm migration, ràng buộc và rollback trên PGlite. Khi có `TEST_DATABASE_URL` chạy thêm trên schema PostgreSQL tạm. |
| HTTP, biên lai và quyền | `src/tests/lifecycle.test.ts` kiểm hóa đơn tr. 89, số dư âm ca 03, 10 người báo chuyển, gửi lại, miễn tiền, phòng hủy và quyền truy cập. |
| Đồng thời | `src/tests/concurrency.test.ts` dùng 29 WebSocket và một client polling. Đo lúc nhận sự kiện, kiểm dữ liệu, hạn chốt, mở lại, nhắc riêng và đóng đúng một lần. |
| Trình duyệt | `tests/e2e/meal.spec.ts` chạy hai kịch bản với Host, cửa sổ Member có kích thước điện thoại, tải ảnh, báo lại và xuất hóa đơn. |

**Kết quả cục bộ khi bàn giao** gồm 57 kiểm thử đạt với cả hai hệ cơ sở dữ liệu, 2 kịch bản Chromium qua Chrome đạt. Khi bỏ `TEST_DATABASE_URL`, nhóm 7 kiểm tra riêng trên PostgreSQL độc lập được bỏ qua. Các số đo cục bộ không thay cho thử tải từ thiết bị thật trên staging.

### Chạy hai kịch bản Chrome qua Nginx

Chạy trong PowerShell tại thư mục gốc sau khi cài thư viện bằng `pnpm install --frozen-lockfile` và chuẩn bị `.env`. Cấu hình [Docker thử nghiệm](../infra/docker/compose.e2e.yaml) dùng cùng image với bản chính, tách riêng project, lưu PostgreSQL trong RAM ở cổng 5435. Dùng cổng web 8081 khi bản chính đang chạy. Chỉ dùng 8080 cho test khi cổng đó đang trống.

```powershell
docker compose pull db
if ($LASTEXITCODE -ne 0) { throw 'Cannot load PostgreSQL' }
docker compose build api web
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$testArgs = @('-p','lunchsync-e2e','-f','compose.yaml','-f','infra/docker/compose.e2e.yaml')
$env:PW_CHANNEL = 'chrome'
$env:E2E_DOCKER_PORT = '8081'
try {
  docker compose @testArgs up --no-build --pull never -d --wait
  if ($LASTEXITCODE -ne 0) { throw 'Test stack unavailable' }
  pnpm test:e2e
  if ($LASTEXITCODE -ne 0) { throw 'Browser tests failed' }
} finally {
  docker compose @testArgs down
  $env:E2E_DOCKER_PORT = $null
}
```

Khi có `E2E_DOCKER_PORT`, Playwright truy cập trực tiếp web thử nghiệm, bỏ qua máy chủ riêng ở cổng 3199. Lệnh dừng ở trên chỉ áp dụng cho project thử. Dữ liệu phòng thử biến mất khi container PostgreSQL tạm dừng.

## Trước khi đưa cho nhóm dùng

- Đặt `PUBLIC_ORIGIN` đúng URL HTTPS công khai, không có dấu gạch chéo cuối. Proxy cùng origin chuyển `/api` và `/socket.io` về NestJS, hỗ trợ nâng cấp WebSocket. Dùng một tiến trình API cho lịch và kênh Socket.IO trong bản này. CI ở `.github/workflows/ci.yml` chạy khi thư mục LunchSync là gốc repository.
- `REMINDER_MINUTES` mặc định 30. Đặt 0 để tắt. Thông báo đi qua phiên trực tuyến của người trả. Chưa có push khi đóng trình duyệt. Tác vụ quét mỗi giây, máy chủ kiểm lại giờ khi ghi món.
- Host tự đặt hàng trên ứng dụng giao đồ ăn và kiểm tra giao dịch. Phần chênh được tính vào chi phí Host kể cả khi giá trị âm. VietQR sinh cục bộ. Ứng dụng ngân hàng thực tế cần được thử ở màn hình xem trước, không cần chuyển tiền để kiểm thử.
- Ảnh JPEG, PNG hoặc WebP tối đa 5 MiB là tùy chọn. Máy chủ kiểm tra và chuyển ảnh thành JPEG, lưu cùng lịch sử lần báo. Chỉ Host và người trả có quyền đọc. Chưa có thời hạn tự xóa. Dùng dữ liệu giả cho đến khi nhóm quyết định chính sách lưu và xóa.
- Chạy [hai vòng UAT](../tests/uat/README.md), kiểm tra log và khôi phục bản sao trên DB thử trước khi phát hành. Chưa có triển khai công khai hoặc test ứng dụng ngân hàng trong đợt code này.
