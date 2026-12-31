# Giặt Là Cô Ba

Ứng dụng React và Node.js để nhận phiếu giặt, theo dõi trạng thái và xem doanh thu trong ngày. Dữ liệu được lưu trong SQLite.

## Yêu cầu

- Node.js 22.13 trở lên

## Cài đặt và chạy

```powershell
npm install
npm run build
npm start
```

Mở <http://localhost:4310>. `npm start` chạy `server.js`, phục vụ giao diện đã build trong `dist/` và API. Hãy chạy lại `npm run build` sau khi sửa giao diện.

- `PORT` đổi cổng Node.js; mặc định là `4310`.
- `DB_PATH` đổi tệp SQLite; mặc định là `shop.db` trong thư mục dự án.

### Chạy chế độ phát triển

Mở hai terminal. Terminal thứ nhất chạy API bằng `npm start` (mặc định cổng `4310`); terminal thứ hai chạy:

```powershell
npm run dev
```

Mở <http://localhost:4311>. Vite phục vụ React và chuyển tiếp `/api` đến `localhost:4310`.

## Chức năng

- Tạo phiếu với tên khách, số điện thoại, dịch vụ và khối lượng.
- Giá/kg: giặt 15.000đ, giặt sấy 20.000đ, giặt ủi 30.000đ.
- Giảm 10% từ 5kg; phiếu gấp cộng thêm 30% sau giảm giá.
- Phiếu gấp có hạn trả trong ngày và hiển thị nhãn **GẤP**; phiếu thường hẹn sau 2 ngày.
- Theo dõi trạng thái mới nhận, đang giặt, chờ trả, đã trả hoặc đã huỷ; xem số phiếu và doanh thu đã trả trong ngày.
- Không có chức năng xuất CSV.

## API

- `GET /api/orders?q=<từ-khoá>&status=<trạng-thái>`: lọc phiếu theo tên/số điện thoại và trạng thái.
- `POST /api/orders`: nhận `customer`, `phone`, `service`, `weight` và `express` (`true`/`false`; bỏ trống mặc định `false`).
- `POST /api/orders/:id/status`: chuyển trạng thái.
- `GET /api/report?date=YYYY-MM-DD`: tổng hợp phiếu đã trả và doanh thu theo ngày.

API giữ nguyên các đường dẫn và trường cũ; dữ liệu phiếu trả về có thêm `express` dạng boolean.

## Dữ liệu và kiểm thử

Khi mở một cơ sở dữ liệu cũ, ứng dụng thêm cột `express` với mặc định `false`; không tính lại giá hay xoá phiếu đã lưu. Sao lưu `shop.db` trước khi chạy phiên bản mới trên dữ liệu thật.

Chạy kiểm thử API và migration:

```powershell
node --test test/orders-discount.test.js
```
