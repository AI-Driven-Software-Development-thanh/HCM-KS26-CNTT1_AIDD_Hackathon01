# Quy ước dự án `cateringbox-order`

## 1. Ngôn ngữ, đặt tên và cấu trúc mã nguồn
- Mọi tên tệp, lớp, phương thức, biến, bảng và cột mới trong cơ sở dữ liệu phải đặt bằng **tiếng Anh có nghĩa** (không dùng tiếng Việt không dấu cho định danh kỹ thuật).
- Backend (Java 17 / Spring Boot 3):
  - `controller/`: chỉ nhận request, gọi service và trả response chuẩn JSON.
  - `service/`: chứa toàn bộ logic nghiệp vụ và kiểm tra quy tắc; ném `ApiException(HttpStatus, message)` khi có lỗi.
  - `repository/`: chỉ định nghĩa truy vấn Spring Data JPA; không chứa logic nghiệp vụ.
  - `model/`: JPA entities ánh xạ trực tiếp bảng MySQL; không để lộ hoặc thay đổi field persistent ngoài ý muốn (ví dụ không gọi `setter` lên entity `MenuItem` chỉ để tính toán tạm).
  - `dto/`: request/response DTO rõ ràng.
- Frontend (React + Vite):
  - Tách mọi lời gọi `fetch` vào `frontend/src/api/ordersApi.js`.
  - Giao diện đặt trong `frontend/src/App.jsx` (và component con nếu cần), dùng tiếng Việt nhất quán với giao diện hiện có.

## 2. Quy ước dữ liệu, tiền tệ và ngày hệ thống
- Ngày hiện tại của hệ thống luôn lấy qua `MealOrderService.getToday()` (đọc từ `CATERINGBOX_TODAY` trong `.env`, mặc định `2026-12-16`). Không dùng `LocalDate.now()` trực tiếp trong nghiệp vụ.
- Mọi giá trị tiền tệ là **số nguyên VND (`int`)**. Không lưu số thực.
- Mọi ngày truyền qua query/body phải kiểm tra nghiêm ngặt định dạng `YYYY-MM-DD` và tính hợp lệ lịch (ví dụ từ chối `2026-13-01`) bằng `parseStrictDate`.
- Không hardcode `id`, tên món, ngày mẫu hay số tiền mẫu từ `init.sql` trong mã nguồn.

## 3. Quy ước API và xử lý lỗi
- Phản hồi lỗi thống nhất qua `GlobalExceptionHandler`: `{ "error": "<thông báo>" }`:
  - `400 Bad Request`: thiếu tham số bắt buộc, sai định dạng ngày, giá trị số không hợp lệ.
  - `404 Not Found`: không tìm thấy đơn hàng hoặc món ăn.
  - `409 Conflict`: vi phạm trạng thái đơn, quá ngày giao, vượt số suất còn lại, vượt số lần tăng suất, hoặc sau giờ chốt bếp.

## 4. Quy ước kiểm chứng và Git
- Không sửa `sample-agent.diff` và không sửa `database/init.sql` gốc (bảng mới tự động tạo qua JPA `ddl-auto=update`).
- Mỗi bước hoàn thành phải kiểm chứng bằng:
  1. Gọi API thật (curl) cho cả ca thành công và ca lỗi.
  2. Kiểm tra trên giao diện React (tải lại trang vẫn còn dữ liệu) và `npm run build` không lỗi.
- Không commit `.env`, `backend/build/`, `backend/.gradle/`, `frontend/node_modules/`.
