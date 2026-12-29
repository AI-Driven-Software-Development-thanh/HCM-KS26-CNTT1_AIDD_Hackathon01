# Kế hoạch triển khai theo từng bước (`cateringbox-order`)

## Bước 1: Kiểm tra môi trường chạy nền & nạp dữ liệu mẫu
- **Công việc**: Đảm bảo MySQL đang chạy, `.env` đúng `DB_PASSWORD`, nạp `database/init.sql`, khởi chạy Backend (`./gradlew bootRun`) và Frontend (`npm run dev`).
- **Cách kiểm**: Truy cập `GET http://localhost:8080/api/health` trả về `"today": "2026-12-16"`; mở `http://localhost:5173` thấy bảng 22 đơn mẫu.

## Bước 2: Hoàn thiện Mục 4.1 (Sửa lỗi tạo đơn, lọc ngày giao, xác nhận đơn)
- **Công việc**:
  - Backend: Thêm hàm tính `remainingBoxes` (không mutate `MenuItem`), chặn vượt suất trong `createOrder` (`409`); hỗ trợ lọc kết hợp `status` + `date` trong `listOrders` (`400` nếu ngày sai); thêm `POST /api/orders/{id}/confirm`.
  - Frontend: Thêm ô chọn `date` vào thanh lọc, thêm nút **Xác nhận** cho đơn `PENDING`.
- **Cách kiểm**:
  - API: tạo đơn vượt suất còn lại (`409`), bằng đúng suất còn lại (`201`), lọc `date=2026-12-18` kèm `status=PENDING`, `date=2026-13-01` (`400`), xác nhận đơn hợp lệ (`200`), xác nhận đơn quá hạn/sai trạng thái (`409`), đơn không tồn tại (`404`).
  - UI: lọc ngày + bấm Xác nhận, tải lại trang dữ liệu vẫn giữ.
- **Git**: Commit tiến độ 1.

## Bước 3: Hoàn thiện Mục 4.2 (Tăng số suất có tính phí và lưu lịch sử)
- **Công việc**:
  - Backend: Tạo entity `QuantityChangeLog` (bảng `quantity_change_logs`) và `QuantityChangeLogRepository`; triển khai `POST /api/orders/{id}/quantity` và `GET /api/orders/{id}` với đầy đủ kiểm tra trạng thái, `newQuantity`, `deliveryDate <= TODAY + 1` (theo quy tắc tự quyết), `modifyCount < 2`, `remainingBoxes`, và công thức phí 100%/90%.
  - Frontend: Thêm thao tác **Tăng suất** và khu vực/modal xem **Lịch sử tăng suất** cho từng đơn.
- **Cách kiểm**:
  - API: tăng 1–10 suất, tăng ≥ 11 suất, tăng vượt suất còn lại (`409`), tăng lần 3 (`409`), `newQuantity` sai (`400`), đơn `deliveryDate <= TODAY` (`409`), đơn `TODAY + 1` (`409` theo quy tắc tự quyết).
  - UI: thực hiện tăng suất, mở lịch sử, tải lại trang kiểm tra lịch sử vẫn còn từ MySQL.
- **Git**: Commit tiến độ 2.

## Bước 4: Hoàn thiện Mục 4.3 (Giao đơn, tính phí dịch vụ, VAT và báo cáo)
- **Công việc**:
  - Backend: Triển khai `POST /api/orders/{id}/deliver` (tính `serviceFee` làm tròn lên hàng nghìn, trần `150.000`, `lateMinutes >= 30` miễn phí; `vatAmount` 8% làm tròn hàng nghìn gần nhất; `totalAmount`; chặn xác nhận/tăng suất sau `DELIVERED`); triển khai `GET /api/reports/daily?date=YYYY-MM-DD`.
  - Frontend: Thêm thao tác **Giao đơn** (nhập `lateMinutes` mặc định 0) cho đơn `CONFIRMED` giao hôm nay; thêm khu vực **Báo cáo theo ngày giao**.
- **Cách kiểm**:
  - API: giao đúng giờ, chạm trần `150.000`, trễ 29 phút vs 30 phút, `lateMinutes < 0` (`400`), giao sai trạng thái/sai ngày (`409`), tăng suất/xác nhận sau `DELIVERED` (`409`), báo cáo `2026-12-15` khớp số liệu mẫu (`4` đơn, `100` suất, `40%`, `5.338.000`), báo cáo thiếu/sai ngày (`400`).
  - UI: thao tác giao đơn và xem báo cáo trên giao diện.
- **Git**: Commit tiến độ 3.

## Bước 5: Phản biện `sample-agent.diff`, tổng hợp bằng chứng và kiểm tra cuối
- **Công việc**:
  - Nạp lại `init.sql`, chạy lại các ca kiểm chứng thật (API + UI + `npm run build`), điền đầy đủ `submission.md` (mục 1–6).
  - Kiểm tra `git status`, `git diff --stat <commit_đầu> HEAD`, đẩy toàn bộ lên GitHub.
- **Cách kiểm**: `npm run build` thành công, không lỗi đỏ trên Console trình duyệt, `git status` sạch, không lộ `.env` hay thư mục build.
