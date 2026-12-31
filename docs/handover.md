# Tài liệu bàn giao: Giặt Là Cô Ba

Người tiếp nhận: người nhận repo

Ngày: 2026-12-31

## App làm gì

Ứng dụng React nhận phiếu giặt; Node.js cung cấp các API và phục vụ bản giao diện đã build. SQLite lưu phiếu trong `shop.db` mặc định hoặc tệp do `DB_PATH` chỉ định. `PORT` mặc định là `4310`.

Phiếu có dịch vụ, khối lượng, tiền, ngày nhận/ngày hẹn và trạng thái. Từ 5kg giảm 10%; phiếu gấp cộng 30% sau giảm giá, hẹn trong ngày và được đánh dấu **GẤP**. Phiếu thường hẹn sau 2 ngày. Trạng thái đi từ mới nhận → đang giặt → chờ trả → đã trả; phiếu mới nhận cũng có thể bị huỷ.

## Cách chạy và kiểm

Yêu cầu Node.js 22.13 trở lên:

```powershell
npm install
npm run build
npm start
```

Mở <http://localhost:4310>. `npm start` dùng `server.js`; máy chủ phục vụ nội dung `dist/`. Chạy `npm run build` sau khi sửa giao diện.

Chế độ phát triển: chạy `npm start` ở một terminal để mở API tại `4310`, rồi chạy `npm run dev` ở terminal khác và mở <http://localhost:4311>. `vite.config.js` proxy `/api` về `localhost:4310`.

Kiểm thử:

```powershell
node --test test/orders-discount.test.js
```

Các API chính: `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/status`, `GET /api/report`. `POST /api/orders` nhận `customer`, `phone`, `service`, `weight`, và `express` (boolean, mặc định `false`).

## Sơ đồ

```mermaid
flowchart LR
    Browser["Trình duyệt<br/>React UI: src/App.jsx"]
    Vite["Vite dev server<br/>localhost:4311"]
    Node["Node HTTP server<br/>server.js / npm start"]
    Dist["Giao diện đã build<br/>dist/"]
    DB[("SQLite<br/>DB_PATH hoặc shop.db")]

    Browser -->|"Chạy dev: trang và assets"| Vite
    Browser -->|"/api/* khi chạy dev"| Vite
    Vite -->|"Proxy API đến localhost:4310"| Node
    Browser -->|"Chạy production: HTTP"| Node
    Node -->|"Phục vụ tệp tĩnh"| Dist
    Dist --> Browser
    Node -->|"node:sqlite"| DB

    subgraph Lifecycle["Vòng đời phiếu giặt"]
        Form["Nhập phiếu<br/>dịch vụ, kg, giặt gấp?"]
        Create["POST /api/orders<br/>kiểm tra và tính tiền"]
        Save["Lưu orders<br/>total, express, pickup_date"]
        Received["Mới nhận"]
        Washing["Đang giặt"]
        Ready["Chờ trả"]
        Delivered["Đã trả"]
        Cancelled["Đã huỷ"]
        Form --> Create --> Save --> Received --> Washing --> Ready --> Delivered
        Received --> Cancelled
    end
    Browser --> Form
    Create --> Node
    Save --> DB
    DB -->|"GET /api/orders"| Browser
```

Agent ban đầu mô tả luồng Vite/Node chưa rõ giữa dev và production. Sơ đồ trên đã được đối chiếu với `vite.config.js` và phần phục vụ `dist/` trong `server.js`: Vite chỉ phục vụ dev; production dùng Node phục vụ `dist/`.

Ba điều agent nói và tôi đã tự đối chiếu:

| Điều agent nói | Tôi kiểm bằng cách | Kết quả |
|---|---|---|
| `PORT` mặc định `4310`, `DB_PATH` mặc định là `shop.db`; máy chủ dùng SQLite. | Đọc phần khởi tạo trong `server.js`, chạy `npm start` và kiểm tra cột/bản ghi trong `shop.db`. | Đúng; app mở tại `localhost:4310`, dữ liệu cũ vẫn có. |
| API nhận/lấy phiếu ở `/api/orders`, trạng thái ở `/api/orders/:id/status`, báo cáo ở `/api/report`; React gọi các API này. | Đối chiếu `server.js` với `src/App.jsx`; dùng giao diện lưu phiếu tái hiện và thấy phiếu xuất hiện trong danh sách. | Đúng. |
| `npm start` chạy Node, còn Vite dev ở `4311` proxy API tới `4310`. | Đọc `package.json` và `vite.config.js`, chạy app production tại `4310`. | Đúng; API của dev cần một terminal `npm start` riêng. |

## README cũ sai ở đâu

- Hướng dẫn `npm run server` không tồn tại; lệnh hiện có là `npm start`.
- Cổng `3000` sai; mặc định production là `4310`, dev là `4311`.
- Nói dữ liệu ở `data.json` sai; ứng dụng dùng SQLite (`shop.db` hoặc `DB_PATH`).
- Nói xuất CSV không còn đúng; route xuất CSV đã bị bỏ.
- Nói chỉ giảm từ 10kg sai; quy tắc hiện tại là từ 5kg, giảm 10%.
- README không nói giao diện production cần build trước, và bỏ qua phiếu gấp.

README đã được cập nhật theo cách chạy và chức năng thực tế.

## Phiếu lỗi #7

- **Tái hiện trước khi sửa:** mở app, chọn Giặt sấy, nhập 5kg. Giao diện hiện 90.000đ; lưu qua phiên bản cũ thì server ghi 100.000đ. Ảnh đã chụp trước và sau khi lưu ở `docs/evidence/bug-7-before.png` và `docs/evidence/bug-7-after.png`.
- **Nguyên nhân:** UI giảm giá khi `weight >= 5`, còn `calc()` trên server chỉ giảm khi `weight > 5`. Ở đúng 5kg, UI và server tính khác nhau.
- **Đã sửa:** server cũng áp dụng ngưỡng `>= 5`. Không đổi route API hay tên trường.
- **Test đỏ trước sửa:** `node --test test/orders-discount.test.js` thất bại với `100000 !== 90000` (expected `90000`, actual `100000`).
- **Test xanh sau sửa:** cùng lệnh; `1` test pass, `0` fail. Test được agent viết trước khi sửa.
- **Phiếu cũ sai giá:** không tự tính lại hay ghi đè các tổng tiền đã lưu. Phiếu gốc `#4 Chị Hạnh` giữ 100.000đ; việc bù/điều chỉnh cho khách do chủ tiệm quyết định. Phiếu thử nghiệm `#5 Hạnh Repro` cũng được giữ theo quyết định của người dùng; đây là dữ liệu thử cục bộ, không phải phiếu gốc.

## Yêu cầu đổi: giặt gấp

- **Đã đổi:** checkbox Giặt gấp; server và giao diện tính giảm 10% từ 5kg rồi cộng 30% nếu gấp; phiếu gấp hẹn cùng ngày, phiếu thường sau 2 ngày; danh sách có nhãn **GẤP**. API trả `express` boolean; nếu bỏ trường này thì mặc định `false`, giá trị không phải boolean bị từ chối.
- **Kiểm thử:** 3kg giặt sấy gấp = 78.000đ; 5kg gấp = 117.000đ; 5kg thường = 90.000đ. Test migration xác nhận năm phiếu cũ giữ nguyên ID, trường, ngày và giá, được coi là `express: false`; khởi động lần hai cũng không làm thay đổi dữ liệu. Kiểm tra UI cho thấy preview 117.000đ, nhãn **GẤP** và hẹn trả cùng ngày.
- **Dữ liệu thật:** trước khi build/chạy phiên bản mới trên DB cũ, đã sao lưu và kiểm tra bản sao tại `D:\IT\AIDD\AIDD_Session14\shop.db.pre-express.sqlite` (ngoài repo, không đẩy lên GitHub). Sau khi migration chạy trên `shop.db`, API/SQLite vẫn có đủ 5 bản ghi ban đầu với tổng tiền cũ; cột mới có mặc định `0`. Không có DB thật trong repo Git.
- **Quay lại:** dừng server trước; giữ một bản sao DB hiện tại để không mất đơn mới. Dùng `git revert 26145dd` để hoàn tác code tính năng; chỉ khôi phục bản sao trước migration khi thật sự cần quay lại schema cũ và sau khi đã bảo toàn các đơn phát sinh kể từ lúc backup. Bản backup là file cục bộ ngoài repo.

## Review

Agent code-review xem hai commit thay đổi trong hội thoại riêng, chỉ báo cáo và không sửa code. Kết luận: không có vấn đề đáng kể cần xử lý; không phát sinh commit sửa review.

## Rủi ro và nợ kỹ thuật (chưa làm)

- Bản ghi lịch sử có giá 100.000đ ở đúng 5kg vẫn giữ nguyên theo yêu cầu bảo toàn dữ liệu; không tự hoàn tiền/điều chỉnh.
- Công thức giá vẫn được viết ở cả `server.js` và `src/App.jsx`; cần giữ hai bên đồng nhất. Test API hiện bao phủ các mức giá mẫu.
- Vite proxy dev đang cố định `localhost:4310`; khi đổi `PORT` cần đảm bảo cấu hình proxy tương ứng.
- `node:sqlite` phát cảnh báo experimental trên Node 22.18 hiện dùng để kiểm thử.
- `npm install` báo 1 phát hiện mức critical trong dependency audit. Chưa nâng dependency vì ngoài phạm vi thay đổi; cần xác minh advisory và xử lý riêng trước khi triển khai thật.
