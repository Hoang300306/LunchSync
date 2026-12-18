# Thử LunchSync với hai người trên cùng máy

Mục tiêu của bài thử là kiểm tra phòng cập nhật khi người khác thao tác, hóa đơn khớp đến từng đồng và chỉ chủ phòng xác nhận được khoản đã nhận. Dùng hai cửa sổ cạnh nhau để quan sát.

## Chuẩn bị

1. [Chạy ứng dụng](../README.md#chạy-thử-trên-máy). Nếu dùng Docker Desktop, mở [trang chủ](http://localhost:8080/) và thử [kiểm tra API](http://localhost:8080/api/health). API cần trả về `{"ok":true}`.
2. Dùng cửa sổ Chrome thường cho **Minh**, chủ phòng (Host). Nhấn **Ctrl + Shift + N** để mở cửa sổ ẩn danh cho **An**, thành viên (Member). Mở cùng địa chỉ ở cả hai cửa sổ. Hai tab trong cùng hồ sơ dùng chung cookie nên có thể bị nhận thành một người.
3. Dùng hồ sơ thử trống nếu đã có tài khoản nhận tiền lưu từ trước. Chỉ nhập dữ liệu mẫu. **Không chuyển tiền, không dùng ảnh biên lai thật.** Mã phòng trong ảnh là ví dụ, hãy dùng mã bạn vừa tạo.

## 1. Vào cùng một phòng

| Cửa sổ | Thao tác | Dấu hiệu đúng |
| --- | --- | --- |
| Minh | Chọn **Tạo phòng mới**, nhập tên `Minh` và tên phòng `Bữa trưa nhóm 7`. Giữ giờ chốt trong tương lai và cách chia mặc định, bấm **Tạo phòng**. | Mã phòng gồm 6 ký tự xuất hiện. Minh có nhãn **Chủ phòng**. |
| An | Nhập mã ở trang chủ, bấm **Tham gia**, điền `An` rồi **Vào phòng**. | Cả hai cửa sổ hiện **Thành viên (2)**. An không có nút mở đặt món. |
| Minh | Chọn **Tài khoản nhận tiền**. Dùng BIN `970436`, số mẫu `00123456789`, tên `TAI KHOAN MAU` rồi **Lưu tài khoản**. | Ứng dụng trở về phòng. Các số mẫu chỉ dùng để kiểm tra hiển thị VietQR. |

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
- **Trang mở được nhưng không tạo được phòng** — kiểm tra cả hai cửa sổ đều dùng `http://localhost:8080` và trùng với `PUBLIC_ORIGIN` khi chạy Docker.
- **Máy khác không vào được phòng** — `localhost` trên mỗi máy trỏ về chính máy đó. Để nhiều máy dùng chung một nhóm phòng, cần triển khai chung web, API và cơ sở dữ liệu trên một máy chủ có địa chỉ truy cập chung.
- **Muốn chạy lại** — tạo phòng mới, dùng mã mới. Không cần xóa cơ sở dữ liệu.

[Kiểm tra thêm các trường hợp đặc biệt](../tests/uat/README.md) · [Chạy tự động qua Chrome và Docker](RUNBOOK.md) · [Trở về trang dự án](../README.md)
