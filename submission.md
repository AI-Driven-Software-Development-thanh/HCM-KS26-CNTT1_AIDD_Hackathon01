# PHIẾU NỘP BÀI – HACKATHON 01

- **Mã đề:** 05
- **Họ và tên:** Trần Hoàng Thanh
- **Lớp:** CNTT1
- **Link repository GitHub:** https://github.com/AI-Driven-Software-Development-thanh/HCM-KS26-CNTT1_AIDD_Hackathon01.git
- **Hệ điều hành:** macOS
- **Phiên bản Java, Node.js:** OpenJDK 17.0.21.1, Node.js v22.18.0

---

## 1. Tài liệu chuẩn bị trước khi giao việc cho agent (mục 4.5)

Ghi đường dẫn các tệp quy ước dự án, đặc tả và kế hoạch trong repository (giảng viên chấm trực tiếp trên các tệp này). Ghi rõ tệp và mục chứa quyết định của bạn về trường hợp tăng suất sau giờ chốt bếp (mục 4.3):

```text
- Quy ước dự án: docs/conventions.md
- Đặc tả nghiệp vụ (gồm trường hợp biên & phạm vi không làm): docs/spec.md
- Kế hoạch triển khai theo từng bước có cách kiểm: docs/plan.md
- Quyết định tăng suất sau giờ chốt bếp (mục 4.3): docs/spec.md – Mục 4
  (Không cho phép tăng suất với đơn có deliveryDate == TODAY + 1 -> trả về HTTP 409 Conflict;
   lý do: bếp đã chốt nguyên liệu và lịch nấu lúc 15:00 ngày trước đó;
   ca kiểm: POST /api/orders/3/quantity {"newQuantity":28} với đơn #3 giao 2026-12-17 -> HTTP 409).
```

---

## 2. Bằng chứng chạy thật – mục 4.1 (Sửa lỗi tạo đơn, lọc theo ngày giao, xác nhận đơn)

Ghi đầu vào và kết quả chạy thật: ca thành công và ca lỗi (VD: tạo đơn vượt số suất còn lại, tạo đơn bằng đúng số suất còn lại, lọc ngày `2026-12-18` kèm trạng thái, ngày sai, xác nhận đơn đã qua ngày giao, xác nhận đơn không tồn tại).

```shell
# Chạy sau khi nạp lại cateringbox-order/database/init.sql và khởi động Backend (TODAY=2026-12-16)
# [1] Tạo đơn vượt số suất còn lại (món 4, 2026-12-19, còn 5, đặt 10)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" -d '{"menuItemId":4,"companyName":"Cong ty A","deliveryDate":"2026-12-19","quantity":10}'
# [2] Tạo đơn bằng đúng số suất còn lại (món 4, 2026-12-19, đặt 5)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders -H "Content-Type: application/json" -d '{"menuItemId":4,"companyName":"Cong ty B","deliveryDate":"2026-12-19","quantity":5}'
# [3] Lọc theo ngày 2026-12-18
curl -s -w "\nHTTP %{http_code}\n" "http://localhost:8080/api/orders?date=2026-12-18"
# [4] Lọc kết hợp ngày 2026-12-18 và status=PENDING
curl -s -w "\nHTTP %{http_code}\n" "http://localhost:8080/api/orders?date=2026-12-18&status=PENDING"
# [5] Lọc ngày sai 2026-13-01
curl -s -w "\nHTTP %{http_code}\n" "http://localhost:8080/api/orders?date=2026-13-01"
# [6] Xác nhận đơn #2 (PENDING, giao đúng hôm nay 2026-12-16)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/2/confirm
# [7] Xác nhận đơn #1 (đã CONFIRMED)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/1/confirm
# [8] Xác nhận đơn không tồn tại #999
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/999/confirm
# [9] Xác nhận đơn quá hạn (chèn tạm #900 giao 2026-12-15 PENDING rồi xoá sau khi kiểm)
mysql -u root -p -D cateringbox_db -e "INSERT INTO meal_orders (id, menu_item_id, company_name, delivery_date, quantity, unit_price, base_amount, status) VALUES (900, 1, 'Cong ty Qua Han', '2026-12-15', 5, 45000, 225000, 'PENDING');"
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/900/confirm
mysql -u root -p -D cateringbox_db -e "DELETE FROM meal_orders WHERE id = 900;"
```

```text
[1] Tao don vuot so suat con lai (mon 4, ngay 2026-12-19, con 5, dat 10):
{"error":"Not enough boxes left for this menu item on that day"}
HTTP 409

[2] Tao don bang dung so suat con lai (mon 4, ngay 2026-12-19, dat 5):
{"order":{"id":23,"menuItem":{"id":4,"name":"Com chay thap cam","unitPrice":40000,"dailyLimit":30},"companyName":"Cong ty B","deliveryDate":"2026-12-19","quantity":5,"unitPrice":40000,"baseAmount":200000,"status":"PENDING","modifyCount":0,"addedAmount":0,"lateMinutes":0,"serviceFee":0,"vatAmount":0,"totalAmount":0,"deliveredDate":null}}
HTTP 201

[3] Loc ngay 2026-12-18 (danh sách id):
[5, 6, 7, 8] | HTTP 200

[4] Loc ngay 2026-12-18 kem status=PENDING (danh sách id):
[5, 7] | HTTP 200

[5] Loc ngay sai 2026-13-01:
{"error":"date is not a valid calendar date"}
HTTP 400

[6] Xac nhan don #2 (PENDING, deliveryDate=2026-12-16):
{"order":{"id":2,"menuItem":{"id":2,"name":"Com suon nuong","unitPrice":50000,"dailyLimit":50},"companyName":"Cong ty Minh Long","deliveryDate":"2026-12-16","quantity":20,"unitPrice":50000,"baseAmount":1000000,"status":"CONFIRMED","modifyCount":0,"addedAmount":0,"lateMinutes":0,"serviceFee":0,"vatAmount":0,"totalAmount":0,"deliveredDate":null}}
HTTP 200

[7] Xac nhan don #1 (da CONFIRMED):
{"error":"Only PENDING orders can be confirmed"}
HTTP 409

[8] Xac nhan don khong ton tai #999:
{"error":"Order not found"}
HTTP 404

[9] Xac nhan don qua han #900 (giao 2026-12-15, PENDING):
{"error":"The delivery date has passed"}
HTTP 409
```

---

## 3. Bằng chứng chạy thật – mục 4.2 (Tăng suất và lịch sử)

Ghi các ca: thêm 1–10 suất, thêm từ 11 suất, thêm vượt số suất còn lại, tăng suất lần 3, số suất mới sai, đơn đã tới ngày giao, xem lịch sử.

```shell
# [1] Tăng 1-10 suất (#5: 40->45, +5, món 1 ngày 2026-12-18 còn đúng 5 suất)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/5/quantity -H "Content-Type: application/json" -d '{"newQuantity":45}'
# [2] Tăng vượt số suất còn lại (#5: 45->46)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/5/quantity -H "Content-Type: application/json" -d '{"newQuantity":46}'
# [3] Tăng từ 11 suất (#10: 20->35, +15, đơn giá 55.000 -> 10*55.000 + 5*49.500 = 797.500)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/10/quantity -H "Content-Type: application/json" -d '{"newQuantity":35}'
# [4] Tăng lần 3 (#9: modifyCount=2)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/9/quantity -H "Content-Type: application/json" -d '{"newQuantity":20}'
# [5] newQuantity sai (<= hiện tại và thêm > 30 suất)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/17/quantity -H "Content-Type: application/json" -d '{"newQuantity":30}'
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/17/quantity -H "Content-Type: application/json" -d '{"newQuantity":61}'
# [6] Đơn đã tới ngày giao (#1: 2026-12-16)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/1/quantity -H "Content-Type: application/json" -d '{"newQuantity":35}'
# [7] Xem lịch sử tăng suất (#10)
curl -s -w "\nHTTP %{http_code}\n" http://localhost:8080/api/orders/10
```

```text
[1] Tang 1-10 suat (#5: 40->45, +5, mon 1 con dung 5 suat):
{"fee":225000,"order":{"id":5,"menuItem":{"id":1,"name":"Com ga xoi mo","unitPrice":45000,"dailyLimit":60},"companyName":"Cong ty Tan Tien","deliveryDate":"2026-12-18","quantity":45,"unitPrice":45000,"baseAmount":1800000,"status":"PENDING","modifyCount":1,"addedAmount":225000,"lateMinutes":0,"serviceFee":0,"vatAmount":0,"totalAmount":0,"deliveredDate":null},"history":[{"id":1,"orderId":5,"oldQuantity":40,"newQuantity":45,"addedBoxes":5,"fee":225000,"createdAt":"2026-12-16"}]}
HTTP 200

[2] Tang vuot so suat con lai (#5: 45->46):
{"error":"Not enough boxes left for this menu item on that day"}
HTTP 409

[3] Tang tu 11 suat (#10: 20->35, +15, don gia 55000 -> phi 797500):
{"fee":797500,"order":{"id":10,"menuItem":{"id":3,"name":"Bun bo Hue","unitPrice":55000,"dailyLimit":40},"companyName":"Cong ty Thanh Cong","deliveryDate":"2026-12-21","quantity":35,"unitPrice":55000,"baseAmount":1100000,"status":"CONFIRMED","modifyCount":1,"addedAmount":797500,"lateMinutes":0,"serviceFee":0,"vatAmount":0,"totalAmount":0,"deliveredDate":null},"history":[{"id":2,"orderId":10,"oldQuantity":20,"newQuantity":35,"addedBoxes":15,"fee":797500,"createdAt":"2026-12-16"}]}
HTTP 200

[4] Tang lan 3 (#9: modifyCount=2):
{"error":"Maximum change limit (2) reached"}
HTTP 409

[5] newQuantity sai (<= cu va +31):
{"error":"newQuantity must be greater than the current quantity"}
HTTP 400
{"error":"One change adds at most 30 boxes"}
HTTP 400

[6] Don da toi ngay giao (#1: 2026-12-16):
{"error":"Cannot increase quantity on or after delivery date"}
HTTP 409

[7] Xem lich su (#10):
{"order":{"id":10,"menuItem":{"id":3,"name":"Bun bo Hue","unitPrice":55000,"dailyLimit":40},"companyName":"Cong ty Thanh Cong","deliveryDate":"2026-12-21","quantity":35,"unitPrice":55000,"baseAmount":1100000,"status":"CONFIRMED","modifyCount":1,"addedAmount":797500,"lateMinutes":0,"serviceFee":0,"vatAmount":0,"totalAmount":0,"deliveredDate":null},"history":[{"id":2,"orderId":10,"oldQuantity":20,"newQuantity":35,"addedBoxes":15,"fee":797500,"createdAt":"2026-12-16"}]}
HTTP 200
```

---

## 4. Bằng chứng chạy thật – mục 4.3 (Giao đơn và báo cáo)

Ghi các ca: giao đúng giờ, phí dịch vụ chạm trần, giao trễ từ 30 phút, số phút trễ sai, giao đơn chưa xác nhận hoặc chưa tới ngày giao, tăng suất sau giờ chốt bếp (theo quyết định của bạn), báo cáo một ngày, báo cáo sai tham số.

```shell
# [1] Giao đúng giờ (#1: 1.350.000 -> phí DV 68.000, VAT 113.000, tổng 1.531.000)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/1/deliver -H "Content-Type: application/json" -d '{"lateMinutes":0}'
# [2] Phí dịch vụ chạm trần 150.000 (chèn tạm #901 tạm tính 3.200.000 giao 2026-12-16 rồi xoá)
mysql -u root -p -D cateringbox_db -e "INSERT INTO meal_orders (id, menu_item_id, company_name, delivery_date, quantity, unit_price, base_amount, status) VALUES (901, 2, 'Cong ty Cap Test', '2026-12-16', 64, 50000, 3200000, 'CONFIRMED');"
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/901/deliver -H "Content-Type: application/json" -d '{"lateMinutes":0}'
mysql -u root -p -D cateringbox_db -e "DELETE FROM meal_orders WHERE id = 901;"
# [3] Giao trễ 29 phút (#2 đã xác nhận ở mục 4.1) và giao trễ 30 phút (#20)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/2/deliver -H "Content-Type: application/json" -d '{"lateMinutes":29}'
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/20/deliver -H "Content-Type: application/json" -d '{"lateMinutes":30}'
# [4] Số phút trễ sai (-5)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/3/deliver -H "Content-Type: application/json" -d '{"lateMinutes":-5}'
# [5] Giao đơn chưa xác nhận (#4 PENDING) và chưa tới ngày giao (#3 2026-12-17)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/4/deliver -H "Content-Type: application/json" -d '{"lateMinutes":0}'
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/3/deliver -H "Content-Type: application/json" -d '{"lateMinutes":0}'
# [6] Tăng suất sau giờ chốt bếp (#3 giao ngày mai 2026-12-17 = TODAY + 1)
curl -s -w "\nHTTP %{http_code}\n" -X POST http://localhost:8080/api/orders/3/quantity -H "Content-Type: application/json" -d '{"newQuantity":28}'
# [7] Báo cáo ngày 2026-12-15
curl -s -w "\nHTTP %{http_code}\n" "http://localhost:8080/api/reports/daily?date=2026-12-15"
# [8] Báo cáo sai tham số (2026-13-01)
curl -s -w "\nHTTP %{http_code}\n" "http://localhost:8080/api/reports/daily?date=2026-13-01"
```

```text
[1] Giao dung gio (#1: 1350000 -> phi DV 68000, VAT 113000, tong 1531000):
{"order":{"id":1,"menuItem":{"id":1,"name":"Com ga xoi mo","unitPrice":45000,"dailyLimit":60},"companyName":"Cong ty An Phat","deliveryDate":"2026-12-16","quantity":30,"unitPrice":45000,"baseAmount":1350000,"status":"DELIVERED","modifyCount":0,"addedAmount":0,"lateMinutes":0,"serviceFee":68000,"vatAmount":113000,"totalAmount":1531000,"deliveredDate":"2026-12-16"}}
HTTP 200

[2] Phi dich vu cham tran 150000 (don tam #901 tam tinh 3200000 giao 2026-12-16):
{"order":{"id":901,"menuItem":{"id":2,"name":"Com suon nuong","unitPrice":50000,"dailyLimit":50},"companyName":"Cong ty Cap Test","deliveryDate":"2026-12-16","quantity":64,"unitPrice":50000,"baseAmount":3200000,"status":"DELIVERED","modifyCount":0,"addedAmount":0,"lateMinutes":0,"serviceFee":150000,"vatAmount":268000,"totalAmount":3618000,"deliveredDate":"2026-12-16"}}
HTTP 200

[3] Giao tre 29 phut (#2) va giao tre 30 phut (#20):
{"order":{"id":2,"menuItem":{"id":2,"name":"Com suon nuong","unitPrice":50000,"dailyLimit":50},"companyName":"Cong ty Minh Long","deliveryDate":"2026-12-16","quantity":20,"unitPrice":50000,"baseAmount":1000000,"status":"DELIVERED","modifyCount":0,"addedAmount":0,"lateMinutes":29,"serviceFee":50000,"vatAmount":84000,"totalAmount":1134000,"deliveredDate":"2026-12-16"}}
HTTP 200
{"order":{"id":20,"menuItem":{"id":3,"name":"Bun bo Hue","unitPrice":55000,"dailyLimit":40},"companyName":"Cong ty Duc Thanh","deliveryDate":"2026-12-16","quantity":20,"unitPrice":55000,"baseAmount":1100000,"status":"DELIVERED","modifyCount":0,"addedAmount":0,"lateMinutes":30,"serviceFee":0,"vatAmount":88000,"totalAmount":1188000,"deliveredDate":"2026-12-16"}}
HTTP 200

[4] So phut tre sai (-5):
{"error":"lateMinutes must be a whole number >= 0"}
HTTP 400

[5] Giao don chua xac nhan (#4 PENDING) va chua toi ngay giao (#3 2026-12-17):
{"error":"Only CONFIRMED orders can be delivered"}
HTTP 409
{"error":"Order can only be delivered on its delivery date"}
HTTP 409

[6] Tang suat sau gio chot bep (#3 giao ngay mai 2026-12-17):
{"error":"Cannot increase quantity after kitchen cutoff for tomorrow's delivery"}
HTTP 409

[7] Bao cao ngay 2026-12-15:
{"date":"2026-12-15","deliveredOrderCount":4,"totalDeliveredBoxes":100,"totalDailyLimit":250,"fillRatePercent":40,"totalRevenue":5338000}
HTTP 200

[8] Bao cao sai tham so (2026-13-01):
{"error":"date is not a valid calendar date"}
HTTP 400
```

---

## 5. Phản biện mã agent – mục 4.4 (`sample-agent.diff`)

| STT | Đoạn mã lỗi | Hậu quả khi chạy thật (ví dụ bằng dữ liệu mẫu) | Cách sửa đúng |
|---|---|---|---|
| 1 | `MealOrderService.listOrders`:<br>`if (date != null) { orders = mealOrderRepository.findByDeliveryDateOrderByIdAsc(date); } else { orders = mealOrderRepository.findAllByOrderByIdAsc(); if (status != null) { ... } }` | Khi truyền đồng thời cả `date` và `status`, điều kiện lọc `status` nằm trong nhánh `else` nên bị bỏ qua hoàn toàn. Ví dụ: gọi `GET /api/orders?date=2026-12-18&status=PENDING` sẽ trả về cả 4 đơn `#5, #6, #7, #8` (gồm `#6 CONFIRMED` và `#8 CANCELLED`) thay vì chỉ `#5, #7`. | Đưa khối `if (status != null)` ra **ngoài** khối `if (date != null) ... else ...` để luôn áp dụng lọc `status` kể cả khi đã lọc theo `date`. |
| 2 | `MealOrderService.remainingBoxes`:<br>`menuItem.setDailyLimit(menuItem.getDailyLimit() - usedBoxes); return menuItem.getDailyLimit();` | Gọi `setDailyLimit` làm thay đổi trực tiếp entity `MenuItem` đang được JPA quản lý. Khi chạy trong `@Transactional` (như `changeQuantity`), Hibernate dirty checking sẽ ghi đè cột `daily_limit` xuống MySQL thành số suất còn lại. Ví dụ: tăng suất đơn `#5` (món 1, ngày `2026-12-18`, `daily_limit = 60`, đã giữ `55`) sẽ làm `menu_items.daily_limit` của món 1 bị ghi đè thành `5`, phá hỏng toàn bộ phép kiểm tra giới hạn suất và tỷ lệ lấp đầy báo cáo. | Không gọi `setDailyLimit` lên entity `MenuItem`; chỉ tính và trả về giá trị cục bộ `return Math.max(0, menuItem.getDailyLimit() - usedBoxes);`. |
| 3 | `MealOrderService.changeQuantity`:<br>`if (order.getDeliveryDate().isBefore(today)) { throw new ApiException(HttpStatus.CONFLICT, ...); }` | Điều kiện `isBefore(today)` chỉ chặn `deliveryDate < TODAY`, bỏ lọt trường hợp `deliveryDate == TODAY` (sai quy tắc mục 4.2: đã tới ngày giao `deliveryDate <= TODAY` → `409`). Ví dụ: với `TODAY = 2026-12-16`, đơn `#1` (`CONFIRMED`, giao `2026-12-16`) và `#2` (`PENDING`, giao `2026-12-16`) vẫn tăng suất được thay vì bị từ chối `409 Conflict`. | Đổi điều kiện thành `if (!order.getDeliveryDate().isAfter(today))` (chặn cả `<` và `== TODAY`; đồng thời áp dụng thêm quy tắc tự quyết sau giờ chốt bếp cho `TODAY + 1`). |

---

## 6. Git, phạm vi sửa và build (mục 4.5)

Dán kết quả `git log --oneline`, `git diff --stat <commit đầu> HEAD`, `git status` và `npm run build` (trong `frontend/`). Ghi 1–2 câu nhận xét: có tệp nào bị sửa ngoài phạm vi không.

```text
=== git log --oneline ===
5c7d7e1 (HEAD -> main) style: nâng cấp giao diện và trải nghiệm người dùng (UI/UX) cho ứng dụng React
8a1a155 docs: hoàn thiện phiếu nộp bài, phản biện sample-agent.diff và bằng chứng chạy thật
03d8b93 feat: thêm giao đơn tính phí dịch vụ VAT, quy tắc chốt bếp và báo cáo ngày (mục 4.3)
c4e61f0 feat: thêm tăng số suất có tính phí và lưu lịch sử tăng suất (mục 4.2)
da4944c feat: sửa lỗi tạo đơn vượt suất, thêm lọc ngày giao và xác nhận đơn (mục 4.1)
35528b9 docs: thêm quy ước dự án, đặc tả nghiệp vụ và kế hoạch triển khai
54f7f32 chore: initial starter-kit
(Sau đó có thêm 1 commit cập nhật mục 6 này trong submission.md.)

=== git diff --stat 54f7f32 5c7d7e1 ===
 .../controller/MealOrderController.java            |   34 +-
 .../cateringbox/controller/ReportController.java   |   23 +
 .../com/cateringbox/dto/ChangeQuantityRequest.java |    8 +
 .../com/cateringbox/dto/DailyReportResponse.java   |   10 +
 .../com/cateringbox/dto/DeliverOrderRequest.java   |    8 +
 .../com/cateringbox/model/QuantityChangeLog.java   |   51 +
 .../repository/MealOrderRepository.java            |    9 +
 .../repository/QuantityChangeLogRepository.java    |    9 +
 .../com/cateringbox/service/MealOrderService.java  |  190 +++-
 .../src/main/resources/application.properties      |    2 +
 .../service/MealOrderServiceCalculationTest.java   |   40 +
 cateringbox-order/frontend/index.html              |    1 +
 cateringbox-order/frontend/src/App.jsx             | 1178 ++++++++++++++++++--
 cateringbox-order/frontend/src/api/ordersApi.js    |   41 +-
 cateringbox-order/frontend/src/styles.css          |  971 +++++++++++++++-
 docs/conventions.md                                |   32 +
 docs/plan.md                                       |   38 +
 docs/spec.md                                       |   91 ++
 submission.md                                      |  226 +++-
 19 files changed, 2835 insertions(+), 127 deletions(-)

=== npm run build (trong cateringbox-order/frontend/) ===
> cateringbox-frontend@1.0.0 build
> vite build

vite v5.4.21 building for production...
transforming (1) index.htmltransforming (22) node_modules/react-dom/index.js✓ 32 modules transformed.
rendering chunks (1)...computing gzip size (0)...computing gzip size (1)...computing gzip size (2)...computing gzip size (3)...dist/index.html                   0.73 kB │ gzip:  0.47 kB
dist/assets/index-q1X4I819.css   14.30 kB │ gzip:  3.33 kB
dist/assets/index-D-Zzw1f-.js   169.09 kB │ gzip: 52.58 kB
✓ built in 332ms

=== git status (sau khi commit submission.md) ===
On branch main
Your branch is up to date with 'origin/main'.
nothing to commit, working tree clean

Nhận xét phạm vi sửa:
Không có tệp nào bị sửa ngoài phạm vi đề bài; chỉ bổ sung tài liệu trong docs/, mã nguồn và unit test trong cateringbox-order/backend/, giao diện nâng cấp UI/UX trong cateringbox-order/frontend/ (không thêm thư viện ngoài, Console đạt 0 lỗi đỏ, 0 cảnh báo, 0 issue form-field) và cập nhật submission.md. Hai tệp gốc sample-agent.diff và cateringbox-order/database/init.sql hoàn toàn nguyên trạng; không commit .env, backend/build/, backend/.gradle/ hay frontend/node_modules/.
```
