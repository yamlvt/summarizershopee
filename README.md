# Shopee AI Summarizer

Extension Chrome tự động đọc trang sản phẩm Shopee (đang mở) và tóm tắt sản phẩm + đánh giá người mua bằng Claude API.

## Cách hoạt động
- Khi bạn mở một trang sản phẩm trên `shopee.vn`, một nút tròn "AI" sẽ nổi ở góc dưới bên phải màn hình.
- Bấm vào nút → extension tự cuộn trang để Shopee tải phần đánh giá → đọc nội dung trang (DOM thật, không phải scraping từ xa) → gửi cho Claude API → hiển thị kết quả trong panel dạng "hoá đơn giấy" trượt ra từ bên phải.
- Kết quả gồm: tên sản phẩm, giá, rating, tóm tắt nhanh, điểm khen/chê từ review, lưu ý, và kết luận.

## Cài đặt (chế độ Developer / unpacked)
1. Giải nén thư mục này ra máy.
2. Mở Chrome, vào `chrome://extensions`.
3. Bật **Developer mode** (góc trên bên phải).
4. Bấm **Load unpacked**, chọn thư mục `shopee-ai-summarizer`.
5. Icon extension sẽ xuất hiện trên thanh công cụ.

## Cài API key
1. Bấm vào icon extension trên thanh công cụ.
2. Dán Anthropic API key (tạo tại https://console.anthropic.com/settings/keys).
3. Bấm **Kiểm tra key** để xác nhận kết nối, sau đó bấm **Lưu**.
4. Key chỉ được lưu cục bộ trên máy bạn (`chrome.storage.local`), không gửi đi đâu khác ngoài trực tiếp tới Anthropic API khi bạn bấm tóm tắt.

## Sử dụng
1. Mở một trang sản phẩm bất kỳ trên `shopee.vn`.
2. Bấm nút tròn "AI" ở góc dưới bên phải.
3. Đợi vài giây trong lúc extension cuộn trang + gọi AI.
4. Đọc kết quả trong panel. Bấm "Tóm tắt lại" nếu muốn chạy lại (ví dụ sau khi tự cuộn xem thêm review).

## Mở rộng sang các nước khác của Shopee
Mặc định extension chỉ chạy trên `shopee.vn`. Muốn hỗ trợ thêm domain khác (vd `shopee.co.id`, `shopee.ph`, `shopee.com.my`...), sửa 2 chỗ trong `manifest.json`:

```json
"host_permissions": ["https://api.anthropic.com/*", "https://*.shopee.vn/*", "https://*.shopee.co.id/*"],
"content_scripts": [{ "matches": ["https://*.shopee.vn/*", "https://*.shopee.co.id/*"], ... }]
```

## Giới hạn hiện tại
- Extension đọc `document.body.innerText` của trang đang mở, giới hạn ~18.000 ký tự đầu để tránh prompt quá dài — với các trang review rất dài, AI có thể không thấy hết toàn bộ review, chỉ phần đã tải khi cuộn.
- Việc tự động cuộn có thể không load hết mọi review nếu Shopee lazy-load theo kiểu "bấm xem thêm" thay vì cuộn — trường hợp này bạn có thể tự cuộn/bấm xem thêm review trước, rồi bấm "Tóm tắt lại".
- Chưa hỗ trợ tóm tắt hàng loạt nhiều sản phẩm cùng lúc (chỉ tóm tắt trang đang mở).
- Chi phí gọi Claude API tính theo API key cá nhân của bạn (theo bảng giá Anthropic), mỗi lần bấm tóm tắt = 1 lần gọi API.

## Cấu trúc thư mục
```
shopee-ai-summarizer/
├── manifest.json     # Cấu hình extension (Manifest V3)
├── background.js     # Service worker — gọi Claude API
├── content.js         # Script chạy trên trang Shopee — nút nổi + panel kết quả
├── popup.html/.js     # Giao diện nhập API key (icon trên thanh công cụ)
└── icons/              # Icon extension
```
