# Đặc tả nghiệp vụ `cateringbox-order`

## 1. Phạm vi thực hiện và Phạm vi không làm
### Trong phạm vi
- Mục 4.1: Sửa lỗi tạo đơn vượt số suất còn lại; lọc đơn theo ngày giao `date` (kết hợp `status`); xác nhận đơn (`PENDING` → `CONFIRMED`).
- Mục 4.2: Tăng số suất có tính phí bậc thang; lưu và hiển thị lịch sử tăng suất trong MySQL.
- Mục 4.3: Giao đơn (`CONFIRMED` → `DELIVERED`), tính phí dịch vụ, VAT, tổng tiền; áp dụng quy tắc tự quyết cho đơn sau giờ chốt bếp; báo cáo doanh thu & tỷ lệ lấp đầy theo ngày giao.
- Mục 4.4: Phản biện 3 lỗi trong `sample-agent.diff` vào `submission.md`.

### Phạm vi không làm (Out of scope)
- Không thêm tính năng đăng nhập, phân quyền người dùng.
- Không thêm chức năng hủy đơn (`CANCELLED`), xóa đơn, hay sửa/xóa món ăn trong thực đơn.
- Không cho phép giảm số suất khi cập nhật số lượng.
- Không thay đổi giá trị `CATERINGBOX_TODAY=2026-12-16` hoặc cấu trúc bảng có sẵn trong `database/init.sql`.

---

## 2. Quy ước chung
- **Đơn giữ suất**: `PENDING`, `CONFIRMED`, `DELIVERED`. Đơn `CANCELLED` không giữ suất.
- **Số suất còn lại** (theo `menuItemId` + `deliveryDate`):
  `remainingBoxes = dailyLimit - SUM(quantity của các đơn giữ suất cùng menuItemId và deliveryDate)` (không âm).

---

## 3. Chi tiết chức năng & Trường hợp biên

### 3.1. Sửa lỗi tạo đơn, lọc theo ngày giao và xác nhận đơn
- **Tạo đơn (`POST /api/orders`)**:
  - Giữ nguyên kiểm tra cũ (`companyName` không rỗng, `menuItemId` tồn tại → `404` nếu không có, `deliveryDate > TODAY` → `400`, `quantity >= 5` → `400`).
  - Bổ sung: nếu `quantity > remainingBoxes` → `409 Conflict`. Nếu `quantity == remainingBoxes` → tạo thành công (`201 Created`).
  - *Trường hợp biên*: đơn `CANCELLED` cùng món, cùng ngày không bị tính vào tổng suất đã giữ.
- **Lọc đơn (`GET /api/orders?status=...&date=YYYY-MM-DD`)**:
  - `status` tùy chọn (sai enum → `400`).
  - `date` tùy chọn (sai định dạng hoặc ngày không tồn tại như `2026-13-01` → `400`).
  - Có thể truyền độc lập hoặc đồng thời cả `status` và `date`, kết quả sắp xếp tăng dần theo `id`.
- **Xác nhận đơn (`POST /api/orders/{id}/confirm`)**:
  - Không tìm thấy đơn → `404`.
  - Trạng thái khác `PENDING` → `409`.
  - `deliveryDate < TODAY` → `409`. Nếu `deliveryDate == TODAY` → vẫn xác nhận được (`200 OK`).

### 3.2. Tăng số suất có tính phí và lưu lịch sử
- **Endpoint**: `POST /api/orders/{id}/quantity` với body `{ "newQuantity": <int> }`, và `GET /api/orders/{id}` để lấy chi tiết đơn + lịch sử.
- **Kiểm tra hợp lệ**:
  - Thiếu `newQuantity` hoặc không phải số nguyên → `400`.
  - Đơn không tồn tại → `404`.
  - Trạng thái khác `PENDING` và `CONFIRMED` (`DELIVERED` hoặc `CANCELLED`) → `409`.
  - `newQuantity <= order.quantity` hoặc `addedBoxes (= newQuantity - order.quantity) > 30` → `400`.
  - `deliveryDate <= TODAY` → `409`.
  - `deliveryDate == TODAY + 1` (đã qua giờ chốt bếp) → xử lý theo **Quy tắc tự quyết (Mục 4)**.
  - `order.modifyCount >= 2` → `409`.
  - `addedBoxes > remainingBoxes` → `409` (không thay đổi đơn). `addedBoxes == remainingBoxes` → hợp lệ.
- **Tính phí tăng suất** (riêng từng lần, theo `order.unitPrice`):
  - 10 suất thêm đầu tiên: `100% × unitPrice`.
  - Từ suất thêm thứ 11 trở đi: `90% × unitPrice`.
- **Cập nhật & Lưu DB**:
  - `order.quantity = newQuantity`, `order.modifyCount += 1`, `order.addedAmount += fee`.
  - Lưu bản ghi mới vào bảng `quantity_change_logs` (`order_id`, `old_quantity`, `new_quantity`, `added_boxes`, `fee`, `created_at = TODAY`).
  - Trả về `{ "order": <MealOrder>, "fee": <int>, "history": <List<QuantityChangeLog>> }`.

### 3.3. Giao đơn, tính phí dịch vụ, VAT và báo cáo
- **Giao đơn (`POST /api/orders/{id}/deliver`)**:
  - Body tùy chọn `{ "lateMinutes": <int> }`. Nếu không truyền → mặc định `0`. Nếu `< 0` hoặc không phải số nguyên → `400`.
  - Đơn không tồn tại → `404`.
  - Trạng thái khác `CONFIRMED` → `409`.
  - `deliveryDate != TODAY` (trước hoặc sau `TODAY`) → `409`.
  - Công thức:
    - `subtotal = baseAmount + addedAmount`
    - `serviceFee`: nếu `lateMinutes >= 30` thì `0`; ngược lại (`0..29` phút) = `min(150000, ceil_to_thousand(subtotal * 5 / 100))` (làm tròn lên hàng nghìn).
    - `vatAmount = round_half_up_to_thousand((subtotal + serviceFee) * 8 / 100)` (phần lẻ từ `500` trở lên làm tròn lên hàng nghìn).
    - `totalAmount = subtotal + serviceFee + vatAmount`.
  - Lưu `lateMinutes`, `serviceFee`, `vatAmount`, `totalAmount`, `status = DELIVERED`, `deliveredDate = TODAY`.
  - Sau khi `DELIVERED`, mọi yêu cầu xác nhận hoặc tăng suất trên đơn này đều trả `409`.
- **Báo cáo theo ngày giao (`GET /api/reports/daily?date=YYYY-MM-DD`)**:
  - Thiếu `date` hoặc `date` không hợp lệ → `400`.
  - Chỉ tính các đơn có `status == DELIVERED` và `deliveryDate == date`.
  - `deliveredOrderCount`: số đơn thỏa điều kiện.
  - `totalDeliveredBoxes`: tổng `quantity` các đơn thỏa điều kiện.
  - `totalDailyLimit`: tổng `dailyLimit` của tất cả các món trong `menu_items`.
  - `fillRatePercent`: `(totalDeliveredBoxes * 100.0 / totalDailyLimit)` làm tròn đến số nguyên (`0.5` làm tròn lên, `BigDecimal` `HALF_UP` hoặc `(boxes * 100 * 2 + totalDailyLimit) / (2 * totalDailyLimit)`).
  - `totalRevenue`: tổng `totalAmount` các đơn thỏa điều kiện.

---

## 4. Quy tắc tự quyết (Mục 4.3 — Tăng suất cho đơn giao ngày mai / sau giờ chốt bếp)
- **Câu hỏi**: Hệ thống có cho phép tăng suất ăn đối với đơn có `deliveryDate == TODAY + 1` (đã qua giờ chốt bếp 15:00 ngày hôm trước) hay không? Nếu cho thì có điều kiện hoặc phụ phí gì?
- **Quyết định**: **Không cho phép tăng suất** đối với đơn có `deliveryDate == TODAY + 1` (tức chỉ cho phép tăng suất khi `deliveryDate > TODAY + 1`, hoặc nói cách khác nếu `deliveryDate <= TODAY + 1` thì trả về `409 Conflict`).
- **Lý do**: Bếp công nghiệp đã chốt định lượng nguyên liệu và kế hoạch chế biến cho ngày mai lúc 15:00 hôm nay. Việc cho phép tăng suất sau giờ chốt bếp dễ gây thiếu hụt nguyên liệu hoặc làm trễ tiến độ giao hàng hàng loạt cho các công ty khác.
- **Ca kiểm chứng**:
  - Dữ liệu: `TODAY = 2026-12-16`, đơn `#3` (món `3`, `deliveryDate = 2026-12-17` = `TODAY + 1`, `quantity = 25`, `status = CONFIRMED`).
  - Thao tác: Gọi `POST /api/orders/3/quantity` với `{"newQuantity": 28}`.
  - Kết quả mong đợi: HTTP `409 Conflict`, body `{"error": "Cannot increase quantity after kitchen cutoff for tomorrow's delivery"}`, số suất của đơn `#3` vẫn giữ nguyên là `25`.
