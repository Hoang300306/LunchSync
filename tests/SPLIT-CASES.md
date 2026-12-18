# LunchSync · 25 ca kiểm thử chia tiền

Tuần 6 chạy **01–22** cho UC-13 và UC-14. Tuần 7 chạy lại cả bộ sau khi có UC-20. Ca 01 dùng số liệu của báo cáo ở trang in 89. Các ca còn lại là đề xuất kiểm thử BR-5, BR-6 và các trường hợp biên.

## Cách đọc kết quả

- Đơn vị là đồng Việt Nam. Dấu chấm phân tách hàng nghìn. Các giá trị trong mỗi dãy lần lượt thuộc về Host, An, Bình, Chi. Ký hiệu `× 30` gồm Host và 29 thành viên.
- `Sᵢ` là tổng tiền món của từng người sau khi chia món chung. Chỉ người có `Sᵢ > 0` tham gia phân bổ. Ghi 0 cho người đứng ngoài phép chia để giữ đúng thứ tự.
- Ba số trong cột hóa đơn lần lượt là tiền món thực tế `T`, phí giao hàng `F` và voucher `V`. Điều kiện đầu vào là `T, F, V ≥ 0` và `V ≤ T + F`.
- Cột chính sách ghi cách chia phí giao hàng, cách chia voucher và đơn vị làm tròn. **Đ** là chia đều, **T** là chia theo tỷ lệ tiền món. Mặc định dùng `Đ/T/1.000`.
- Tính chính xác `T × Sᵢ / ΣSᵢ + Fᵢ − Vᵢ` bằng phân số với tử và mẫu nguyên. Chỉ làm tròn một lần ở cuối theo quy tắc half-up. Không tính lại từ các cột đã rút gọn để hiển thị.
- `Dᵢ` là dãy tiền sau làm tròn, gồm cả phần của Host. Kiểm tra `ΣDᵢ + Rhost = T + F − V`. Chi phí ròng của Host là `Dhost + Rhost`. Cột **Thu** ghi số bản ghi `payment` cần tạo.

**Quy ước đề xuất** được đánh dấu † ở các ca liên quan. Khi tắt làm tròn nghìn đồng, dùng half-up đến 1 đồng. Từ chối nếu tổng tiền món bằng 0 hoặc có phần thô âm. Chỉ tạo khoản thu cho người khác Host có `Dᵢ > 0`. Nếu không có khoản thu, tự đóng phòng sau quyết toán. Host vẫn nhận chênh lệch có dấu khi không đặt món.

## Tuần 6 · 22 ca tính tiền và kiểm tra đầu vào

| Ca | Sᵢ | Hóa đơn T / F / V | Chính sách | Dᵢ mong đợi hoặc lỗi | Rhost | Thu |
|---|---|---|---|---|---|---|
| 01 | 58.000, 45.000, 72.000, 35.000 | 210.000 / 20.000 / 30.000 | Đ/T/1.000 | 55.000, 44.000, 67.000, 35.000 | −1.000 | 3 |
| 02 † | 42.200 | 42.000 / 1.750 / 200 | Đ/T/1.000 | 44.000 | −450 | 0 |
| 03 † | 0, 20.000, 20.000 | 40.000 / 1.000 / 0 | Đ/T/1.000 | 0, 21.000, 21.000 | −1.000 | 2 |
| 04 | 30.000, 0, 10.000 | 40.000 / 2.000 / 0 | Đ/T/1.000 | 31.000, 0, 11.000 | 0 | 1 |
| 05 | 40.000, 60.000 | 90.000 / 10.000 / 10.000 | Đ/T/1.000 | 37.000, 53.000 | 0 | 1 |
| 06 | 30.000, 70.000 | 100.000 / 10.000 / 20.000 | Đ/T/1.000 | 29.000, 61.000 | 0 | 1 |
| 07 | 30.000, 70.000 | 100.000 / 10.000 / 20.000 | T/Đ/1.000 | 23.000, 67.000 | 0 | 1 |
| 08 | 30.000, 70.000 | 100.000 / 10.000 / 20.000 | T/T/1.000 | 27.000, 63.000 | 0 | 1 |
| 09 | 30.000, 70.000 | 100.000 / 10.000 / 20.000 | Đ/Đ/1.000 | 25.000, 65.000 | 0 | 1 |
| 10 | 1.499, 1.500, 1.501 | 4.500 / 0 / 0 | Đ/T/1.000 | 1.000, 2.000, 2.000 | −500 | 2 |
| 11 | 1.100, 2.200, 3.300 | 6.600 / 0 / 0 | Đ/T/1.000 | 1.000, 2.000, 3.000 | +600 | 2 |
| 12 † | 10.000, 10.000 | 20.000 / 1 / 0 | Đ/T/1 | 10.001, 10.001 | −1 | 1 |
| 13 † | 10.000, 10.000, 10.000 | 30.000 / 1 / 0 | Đ/T/1 | 10.000, 10.000, 10.000 | +1 | 2 |
| 14 | 10.000 × 30 | 300.000 / 10.000 / 0 | Đ/T/1.000 | 10.000 × 30 | +10.000 | 29 |
| 15 | 1.000, 9.000 | 10.000 / 120.000 / 0 | Đ/T/1.000 | 61.000, 69.000 | 0 | 1 |
| 16 † | 20.000, 20.000 | 40.000 / 2.000 / 42.000 | Đ/T/1.000 | 0, 0 | 0 | 0 |
| 17 † | 10.000, 499 | 10.499 / 0 / 0 | Đ/T/1.000 | 10.000, 0 | +499 | 0 |
| 18 † | 10.000, 10.000 | 9.007.199.254.740.993 / 0 / 0 | Đ/T/1 | 4.503.599.627.370.497, 4.503.599.627.370.497 | −1 | 1 |
| 19 | 10.000, 90.000 | 100.000 / 2.000 / 95.000 | Đ/T/1.000 | 2.000, 6.000 | −1.000 | 1 |
| 20 | 10.000, 20.000, 30.000 | 61.500 / 1.000 / 4.000 | Đ/T/1.000 | 10.000, 20.000, 29.000 | −500 | 2 |
| 21 † | 0, 0 | 10.000 / 0 / 0 | Đ/T/1.000 | Từ chối vì ΣSᵢ bằng 0 | — | 0 |
| 22 † | 1.000, 99.000 | 100.000 / 0 / 2.002 | Đ/Đ/1.000 | Từ chối vì phần thô của Host là −1 đồng | — | 0 |

- **01** phải thu 146.000 từ An, Bình và Chi. Host chịu 55.000 − 1.000 = 54.000. Tổng đúng 200.000.
- **03** kiểm tra khi Host chỉ đứng ra đặt hộ. Tổng thu 42.000 vượt hóa đơn 41.000 đúng 1.000. Giao diện cần hiển thị rõ chênh lệch này.
- **06–09** giữ nguyên dữ liệu để so sánh đủ bốn cách kết hợp chia phí và voucher.
- **14** kiểm tra phần dư tích lũy của 30 người. Tránh giới hạn tổng phần dư của Host ở 1.000 đồng.
- **18** chỉ dùng để thử độ chính xác của bộ tính và việc truyền số lớn qua JSON dưới dạng chuỗi. Giá trị `T` bằng `2^53 + 1`.
- **20** kiểm tra phần thô của An bằng đúng 19.500 khi phí và voucher có phần lẻ. Làm tròn sớm có thể thay đổi kết quả.

## Tuần 7 · 3 ca chia món chung

Thứ tự tham gia là Host, An, Bình. Host nhập các món chung. Kiểm tra cả dãy `Sᵢ` trước khi gọi bộ tính để phát hiện món bị cộng hai lần.

| Ca | Món và người được chọn | Sᵢ mong đợi | Hóa đơn T / F / V | Chính sách | Dᵢ mong đợi hoặc lỗi | Rhost | Thu |
|---|---|---|---|---|---|---|---|
| 23 † | 1 × 10.001, chọn Bình, An, Host | 3.334, 3.334, 3.333 | 10.001 / 0 / 0 | Đ/T/1 | 3.334, 3.334, 3.333 | 0 | 2 |
| 24 | Host có món riêng 20.000, món chung 2 × 5.250 chọn An và Bình | 20.000, 5.250, 5.250 | 30.500 / 1.500 / 0 | Đ/T/1.000 | 21.000, 6.000, 6.000 | −1.000 | 2 |
| 25 | 1 × 30.000, bật chia chung và bỏ trống danh sách | — | — | — | Từ chối lưu món vì chưa chọn ai | — | 0 |

Ca 23 chia hai đồng dư cho Host rồi An theo thứ tự tham gia, dù Bình được chọn trước. Ca 24 chỉ chia món chung cho hai người được chọn. Ca 25 phải dừng tại bước đăng ký món, trước khi quyết toán.

## Kiểm tra khi tích hợp

- Trước khi quyết toán, phòng ở `LOCKED` và chưa có `settlement`. Với ca thành công, lưu đúng một hóa đơn kèm `policy_snapshot`, `r_host` và đúng số khoản thu `UNPAID`. Phòng chuyển sang `SETTLING`. Riêng **02, 16, 17** áp dụng đề xuất tự chuyển tiếp sang `CLOSED`.
- Khi **21, 22** bị từ chối, phòng còn `LOCKED`, không có hóa đơn hay khoản thu mới và không phát sự kiện `settlement.breakdownReady`.
- Khi **25** bị từ chối, phòng còn `ORDERING`, danh sách món và tổng tiền giữ nguyên.

Đối chiếu báo cáo theo **trang in** 6, 14, 28–29, 64, 83–89, 108, 113 và 118–119. Trang in 89 tương ứng trang PDF 92.
