// background.js — service worker (Manifest V3)
// Nhận nội dung trang từ content script, gọi Claude API, trả kết quả tóm tắt về.

const MODEL = "claude-sonnet-4-6";

const SYSTEM_PROMPT = `Bạn là trợ lý phân tích trang sản phẩm Shopee.
Người dùng sẽ gửi cho bạn toàn bộ văn bản hiển thị trên một trang sản phẩm Shopee
(bao gồm tên sản phẩm, giá, mô tả, và các đánh giá của người mua nếu trang đã tải).

Nhiệm vụ:
1. Xác định tên sản phẩm, mức giá, và đánh giá trung bình (nếu có trong văn bản).
2. Viết 1 đoạn tóm tắt ngắn gọn (2-3 câu) sản phẩm này là gì, dùng để làm gì.
3. Tổng hợp đánh giá của người mua thành các mục: điểm được khen nhiều nhất,
   điểm bị chê nhiều nhất, và các lưu ý quan trọng (size, chất lượng, đóng gói,
   vận chuyển, độ chính xác so với mô tả...).
4. Đưa ra 1 câu kết luận trung lập, không tâng bốc, về việc có đáng cân nhắc mua không.

CHỈ trả lời bằng JSON hợp lệ, không kèm markdown backticks, không có chữ nào khác
ngoài JSON, đúng theo cấu trúc:
{
  "product_name": string,
  "price": string,
  "rating": string,
  "quick_summary": string,
  "pros": string[],
  "cons": string[],
  "notes": string[],
  "verdict": string,
  "reviews_found": boolean
}
Nếu không tìm thấy đủ dữ liệu đánh giá trong văn bản (ví dụ trang chưa tải phần
review), đặt "reviews_found": false, để "pros"/"cons"/"notes" là mảng rỗng, nhưng
vẫn điền các trường còn lại dựa trên thông tin có sẵn. Luôn trả lời bằng tiếng Việt.`;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "SUMMARIZE_PRODUCT") {
    handleSummarize(message.payload)
      .then((result) => sendResponse({ ok: true, data: result }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true; // giữ kênh async mở
  }
  if (message?.type === "TEST_API_KEY") {
    testApiKey(message.apiKey)
      .then((result) => sendResponse({ ok: true, data: result }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});

async function getApiKey() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  if (!apiKey) {
    throw new Error(
      "Chưa có API key. Bấm vào icon extension trên thanh công cụ để nhập API key."
    );
  }
  return apiKey;
}

async function callClaude(apiKey, userText, maxTokens) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userText }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    let friendly = `Lỗi API (mã ${response.status}).`;
    if (response.status === 401) friendly = "API key không hợp lệ.";
    if (response.status === 429) friendly = "Đã vượt giới hạn request, thử lại sau.";
    throw new Error(`${friendly} ${errText.slice(0, 200)}`);
  }

  return response.json();
}

async function handleSummarize({ pageText, url }) {
  const apiKey = await getApiKey();

  const userText = `URL sản phẩm: ${url}\n\n--- NỘI DUNG TRANG ---\n${pageText}`;

  const data = await callClaude(apiKey, userText, 1500);
  const textBlock = data.content?.find((b) => b.type === "text");
  if (!textBlock) throw new Error("Không nhận được phản hồi hợp lệ từ AI.");

  const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error("Không thể phân tích phản hồi của AI (định dạng JSON lỗi).");
  }
  return parsed;
}

async function testApiKey(apiKey) {
  if (!apiKey) throw new Error("Vui lòng nhập API key.");
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 16,
      messages: [{ role: "user", content: "OK" }],
    }),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("API key không hợp lệ.");
    throw new Error(`Lỗi kết nối (mã ${response.status}).`);
  }
  return true;
}
