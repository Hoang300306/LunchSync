# Thử LunchSync với hai người hoặc điện thoại thật

Mục tiêu của bài thử là kiểm tra phòng cập nhật khi người khác thao tác, hóa đơn khớp đến từng đồng và chỉ chủ phòng xác nhận được khoản đã nhận. Bạn có thể mở **hai cửa sổ cạnh nhau** trên cùng máy, hoặc dùng **máy tính + điện thoại thật** qua Cloudflare Tunnel miễn phí.

## Chuẩn bị

1. [Chạy ứng dụng](../README.md#chạy-thử-trên-máy). Nếu dùng Docker Desktop, mở [trang chủ](http://localhost:8080/) và thử [kiểm tra API](http://localhost:8080/api/health). API cần trả về `{"ok":true}`.
2. Dùng cửa sổ Chrome thường cho **Minh**, chủ phòng (Host). Nhấn **Ctrl + Shift + N** để mở cửa sổ ẩn danh cho **An**, thành viên (Member). Mở cùng địa chỉ ở cả hai cửa sổ. Hai tab trong cùng hồ sơ dùng chung cookie nên có thể bị nhận thành một người.
3. Dùng hồ sơ thử trống nếu đã có tài khoản nhận tiền lưu từ trước. Chỉ nhập dữ liệu mẫu. **Không chuyển tiền, không dùng ảnh biên lai thật.** Mã phòng trong ảnh là ví dụ, hãy dùng mã bạn vừa tạo.

## Chạy demo với điện thoại thật (Cloudflare Tunnel miễn phí)

Cách này cho phép người khác dùng điện thoại (kể cả mạng 4G) quét mã QR mời để vào phòng ngay mà không cần thuê server hay cấu hình mạng.

1. **Terminal 1 — Khởi động LunchSync** (giữ nguyên cửa sổ này):

```powershell
cd LunchSync
.\Start-LunchSync.cmd
```

Chờ hiện dòng `LunchSync · http://127.0.0.1:3000/`. *(Nếu chưa cài `pnpm` trên máy, lần đầu `npx` sẽ tự tải `pnpm` trong khoảng 15–30 giây hoặc bạn có thể chạy `corepack enable` trước để dùng `pnpm` có sẵn cùng Node.js 24.)*

2. **Cài `cloudflared`** (chỉ cần làm một lần trên Windows):

```powershell
winget install --id Cloudflare.cloudflared
```

3. **Terminal 2 — Mở đường hầm HTTPS tạm thời** (mở một cửa sổ PowerShell mới):

```powershell
cloudflared tunnel --url http://127.0.0.1:3000
```

Nếu PowerShell báo chưa nhận diện lệnh `cloudflared`, nạp lại `PATH` hoặc gọi trực tiếp tệp thực thi:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
cloudflared tunnel --url http://127.0.0.1:3000
# Hoặc gọi trực tiếp:
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:3000
```

4. **Lấy link và mở đúng cách:** Khi log hiện `Registered tunnel connection`, cuộn lên hoặc xuống trong Terminal 2 để tìm dòng chứa đường dẫn dạng `https://xxxx-xxxx-xxxx.trycloudflare.com`.
   - **Trên máy tính (Chủ phòng):** Mở đúng link `https://xxxx-xxxx-xxxx.trycloudflare.com` đó (**không** mở `127.0.0.1:3000`), vì mã QR mời lấy theo địa chỉ trình duyệt đang mở.
   - **Trên điện thoại (Thành viên):** Dùng camera hoặc app quét mã QR trên màn hình Chủ phòng để vào thẳng phòng (không cần đăng ký tài khoản).
5. Giữ nguyên cả 2 cửa sổ terminal trong suốt quá trình thử. Khi xong, nhấn `Ctrl + C` ở cả hai cửa sổ để dừng.

## 1. Vào cùng một phòng

| Cửa sổ | Thao tác | Dấu hiệu đúng |
| --- | --- | --- |
| Minh | Chọn **Tạo phòng mới**, nhập tên `Minh` và tên phòng `Bữa trưa nhóm 7`. Giữ giờ chốt trong tương lai và cách chia mặc định, bấm **Tạo phòng**. | Mã phòng gồm 6 ký tự xuất hiện. Minh có nhãn **Chủ phòng**. |
| An | Nhập mã ở trang chủ, bấm **Tham gia**, điền `An` rồi **Vào phòng**. | Cả hai cửa sổ hiện **Thành viên (2)**. An không có nút mở đặt món. |
| Minh | Chọn **Tài khoản nhận tiền**. Dùng BIN `970436`, số mẫu `00123456789`, tên `TAI KHOAN MAU` rồi **Lưu tài khoản**. | Ứng dụng trở về phòng. Các số mẫu chỉ dùng để kiểm tra hiển thị VietQR. |

## Quay món để gợi ý hoặc chốt nhanh (tùy chọn)

Dùng khi cả nhóm muốn có gợi ý ngay thay vì bình chọn. Làm sau mục 1, trước khi mở đặt món.

| Cửa sổ | Thao tác | Dấu hiệu đúng |
| --- | --- | --- |
| Minh | Trong phòng, bấm **Quay món**. Chọn các **Nhóm món** muốn quay (bấm viên để bật/tắt, bấm **· N món** để xem danh sách món của nhóm) rồi bấm **Quay ngay**. | Băng cuộn kiểu mở hộp hiện các món trong nhóm, có tiếng “tạch” khi ô lướt qua vạch; nút loa bên phải bật/tắt âm thanh. Trong lúc băng còn chạy, cửa sổ An **chưa** thấy tên món hay dòng “Minh vừa quay”. |
| Minh | Chờ băng dừng tự nhiên, hoặc bấm vào chỗ bất kỳ (hay nhấn **Esc**) để bỏ qua. | Popup hiện món vừa quay, liên kết **Google Maps**, **GrabFood**, **ShopeeFood** (bấm ShopeeFood để chọn khu vực giao hàng) và hai nút **Chọn &lt;món&gt;**, **Đóng**. |
| An | Quan sát cửa sổ mình ngay lúc Minh bỏ qua. | An chỉ thấy tên món, dòng “Minh vừa quay ra &lt;món&gt;” và số **Lịch sử quay (1)** khi băng đã dừng hoặc bị bỏ qua. |
| Cả hai | Bấm **Lịch sử quay** để mở danh sách. | Lượt mới nhất có nhãn *Mới nhất*, ghi người quay và **Lần 1**; mỗi phòng giữ tối đa 50 lượt gần nhất, số **Lần N** vẫn tăng đều sau đó. |

![Popup kết quả quay kèm liên kết tìm quán](demo/roll.png)

Xong phần này, Minh bấm **Chọn &lt;món&gt;**, quay lại phòng bấm **Mở đặt món** rồi tiếp tục từ bước thêm món ở mục 2 (có thể bỏ qua các bước bình chọn).

## 2. Bình chọn và đặt món chung

1. Minh bấm **Tạo bình chọn**, điền `Bếp Xanh` và `Cơm nhà`, sau đó **Bắt đầu bình chọn**.
2. An chọn **Bếp Xanh**. Kiểm tra ở cửa sổ Minh rằng Bếp Xanh nhận 1 phiếu mà không phải tải lại trang.
3. Minh bấm **Chốt bình chọn** rồi **Chốt và mở đặt món**.
4. An chọn **Thêm món**, nhập `Gà nướng`, số lượng 1, đơn giá `81000`, ghi chú `Ít cay`. Chọn **Chia món với mọi người**, tích thêm Minh để có cả hai người rồi **Lưu món**.

**Đạt khi** Minh thấy món và ghi chú của An. Tổng tiền món là 81.000 đồng, mỗi người tạm tính 40.500 đồng.

![Chủ phòng thấy món của An, ghi chú và phần tiền của mình](demo/order.png)

## 3. Kiểm tra hóa đơn

Minh bấm **Chốt đơn** → **Xác nhận chốt đơn**. Lúc này An không thể sửa món. Minh chọn **Nhập hóa đơn**, giữ tiền món 81.000 đồng, phí giao hàng và giảm giá đều 0. Bấm **Kiểm tra hóa đơn** rồi **Xác nhận chia tiền**.

| Khoản cần đối chiếu | Kết quả đúng |
| --- | ---: |
| Mỗi phần trước khi làm tròn | 40.500 đ |
| An cần chuyển sau khi làm tròn | 41.000 đ |
| Chênh lệch trên cả hai phần, 81.000 − 2 × 41.000 | −1.000 đ |
| Chi phí cuối cùng của Minh, 41.000 − 1.000 | 40.000 đ |
| Tổng chi phí thực tế, 40.000 + 41.000 | 81.000 đ |

Ở cửa sổ Minh, đối chiếu dòng **Phần thực tế của chủ phòng**. Mục chi tiết vẫn hiển thị số tiền làm tròn của từng phần. Ở cửa sổ An, kiểm tra nút **Khoản của tôi · 41.000 đ**.

![Bảng chia tiền có chênh lệch làm tròn](demo/split.png)

## 4. Thử một giao dịch bị từ chối rồi được xác nhận

1. An chọn **Khoản của tôi**. Kiểm tra số tiền và mã VietQR trên màn hình, không quét bằng ứng dụng ngân hàng. Trong phòng thử, bấm **Tôi đã chuyển khoản** và để trống ảnh.
2. Minh mở **Đối soát thanh toán**, chọn **Từ chối**, nhập `Chưa nhận được` rồi **Gửi lý do**. An phải thấy lý do ở cửa sổ còn lại.
3. An chọn một ảnh minh họa như [ảnh trang chủ](demo/home.png) và báo lại. Minh thử **Xem biên lai**, sau đó bấm **Xác nhận** → **Xác nhận đã nhận tiền**.
4. Cả hai cửa sổ phải hiện **Đã đóng**. An thử **Tải ảnh hóa đơn**, kiểm tra tệp PNG và mở **Lịch sử** trước khi đóng cửa sổ ẩn danh.

## Nếu kết quả khác dự kiến

- **Hai cửa sổ cùng là Minh** — mở một cửa sổ ẩn danh hoặc trình duyệt khác, tránh mở thêm tab cùng hồ sơ.
- **Không thấy chỗ quét VietQR chuyển tiền** — mã VietQR chỉ hiển thị ở màn hình **Thành viên** (mục **Khoản của tôi**), không hiển thị ở màn hình **Chủ phòng** (người nhận tiền). Nếu Thành viên vẫn chưa thấy, kiểm tra Chủ phòng đã lưu **Tài khoản nhận tiền** chưa.
- **Tiền món từng người khác dự kiến** — mặc định mỗi món tính riêng 100% cho người thêm; chỉ khi bật **Chia món với mọi người** và tích chọn các thành viên thì món đó mới chia đều cho những người được chọn.
- **`cloudflared` báo không nhận diện lệnh** — mở PowerShell mới, chạy `$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")`, hoặc gọi trực tiếp `& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:3000`.
- **Chạy `Start-LunchSync.cmd` bị dừng ở `npx` / chưa có `pnpm`** — chờ `npx` tải `pnpm` lần đầu (15–30 giây) hoặc bật `corepack enable` để dùng `pnpm` sẵn của Node.js 24.
- **Trang mở được nhưng không tạo được phòng** — kiểm tra cả hai cửa sổ đều dùng `http://localhost:8080` và trùng với `PUBLIC_ORIGIN` khi chạy Docker.
- **Máy khác không vào được phòng** — `127.0.0.1` / `localhost` trên mỗi máy trỏ về chính máy đó. Để điện thoại hoặc máy khác quét QR vào chung phòng, hãy dùng [hướng dẫn Cloudflare Tunnel ở trên](#chạy-demo-với-điện-thoại-thật-cloudflare-tunnel-miễn-phí) hoặc triển khai lên máy chủ có HTTPS.
- **Muốn chạy lại** — tạo phòng mới, dùng mã mới. Không cần xóa cơ sở dữ liệu.

[Kiểm tra thêm các trường hợp đặc biệt](../tests/uat/README.md) · [Chạy tự động qua Chrome và Docker](RUNBOOK.md) · [Trở về trang dự án](../README.md)
