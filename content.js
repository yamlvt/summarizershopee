// content.js — chạy trên các trang shopee.vn
// Tạo nút nổi + panel kiểu "hoá đơn giấy" hiển thị tóm tắt AI.

(() => {
  if (document.getElementById("ssr-host")) return; // tránh inject trùng

  const host = document.createElement("div");
  host.id = "ssr-host";
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>${STYLES}</style>
    <button class="ssr-launcher" id="ssrLauncher" title="Tóm tắt sản phẩm bằng AI">
      <span class="ssr-launcher-dot"></span>
      <span class="ssr-launcher-label">AI</span>
    </button>
    <div class="ssr-panel" id="ssrPanel" aria-hidden="true">
      <div class="ssr-panel-inner">
        <button class="ssr-close" id="ssrClose" aria-label="Đóng">×</button>
        <div class="ssr-stamp">AI<br/>ĐÃ ĐỌC</div>
        <div class="ssr-body" id="ssrBody">
          ${renderIdleState()}
        </div>
      </div>
    </div>
  `;

  const launcher = root.getElementById("ssrLauncher");
  const panel = root.getElementById("ssrPanel");
  const closeBtn = root.getElementById("ssrClose");
  const body = root.getElementById("ssrBody");

  launcher.addEventListener("click", () => {
    // Chỉ mở/đóng panel. KHÔNG tự động tóm tắt — việc đọc trang & gọi AI
    // chỉ bắt đầu khi người dùng bấm nút "Tóm tắt trang này" bên trong panel.
    const isOpen = panel.classList.toggle("ssr-open");
    panel.setAttribute("aria-hidden", String(!isOpen));
  });

  closeBtn.addEventListener("click", () => {
    panel.classList.remove("ssr-open");
    panel.setAttribute("aria-hidden", "true");
  });

  // Theo dõi khi Shopee điều hướng dạng SPA (đổi sản phẩm mà không tải lại trang)
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      delete body.dataset.loaded;
      body.innerHTML = renderIdleState();
      panel.classList.remove("ssr-open");
    }
  }, 1000);

  async function runSummary(bodyEl) {
    bodyEl.innerHTML = renderLoadingState();
    try {
      await autoScrollToLoadReviews();
      const pageText = extractPageText();
      const response = await chrome.runtime.sendMessage({
        type: "SUMMARIZE_PRODUCT",
        payload: { pageText, url: location.href },
      });
      if (!response?.ok) throw new Error(response?.error || "Có lỗi xảy ra.");
      bodyEl.dataset.loaded = "true";
      bodyEl.innerHTML = renderResult(response.data);
    } catch (err) {
      bodyEl.innerHTML = renderErrorState(err.message);
      const retryBtn = bodyEl.querySelector("#ssrRetry");
      if (retryBtn) retryBtn.addEventListener("click", () => runSummary(bodyEl));
    }
  }

  // Cuộn trang xuống từng đoạn để trigger Shopee load phần đánh giá (lazy-load)
  async function autoScrollToLoadReviews() {
    const startY = window.scrollY;
    const step = Math.max(window.innerHeight * 0.8, 400);
    const maxScrolls = 10;
    for (let i = 0; i < maxScrolls; i++) {
      window.scrollBy({ top: step, behavior: "instant" });
      await sleep(220);
      const nearBottom =
        window.scrollY + window.innerHeight >= document.body.scrollHeight - 50;
      if (nearBottom) break;
    }
    await sleep(300);
    window.scrollTo({ top: startY, behavior: "instant" });
  }

  function extractPageText() {
    const raw = document.body.innerText || "";
    const cleaned = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    const LIMIT = 18000;
    return cleaned.length > LIMIT ? cleaned.slice(0, LIMIT) : cleaned;
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
  }

  function renderIdleState() {
    return `
      <div class="ssr-header">
        <div class="ssr-eyebrow">HOÁ ĐƠN TÓM TẮT</div>
        <div class="ssr-title">Sẵn sàng đọc trang này</div>
      </div>
      <p class="ssr-hint">
        Bấm nút bên dưới để AI tự cuộn trang, đọc thông tin sản phẩm và
        đánh giá người mua, rồi tóm tắt lại cho bạn.
      </p>
      <button class="ssr-primary-btn" id="ssrStart">Tóm tắt trang này</button>
    `;
  }

  function renderLoadingState() {
    return `
      <div class="ssr-header">
        <div class="ssr-eyebrow">ĐANG IN HOÁ ĐƠN…</div>
        <div class="ssr-title">Đang đọc &amp; tóm tắt</div>
      </div>
      <div class="ssr-loading">
        <div class="ssr-loading-bar"></div>
        <div class="ssr-loading-bar"></div>
        <div class="ssr-loading-bar short"></div>
      </div>
      <p class="ssr-hint">Đang cuộn trang để tải đánh giá và gọi AI phân tích…</p>
    `;
  }

  function renderErrorState(message) {
    return `
      <div class="ssr-header">
        <div class="ssr-eyebrow">LỖI</div>
        <div class="ssr-title">Không tóm tắt được</div>
      </div>
      <p class="ssr-hint ssr-error">${escapeHtml(message)}</p>
      <button class="ssr-primary-btn" id="ssrRetry">Thử lại</button>
    `;
  }

  function renderResult(data) {
    const pros = (data.pros || [])
      .map((p) => `<li>${escapeHtml(p)}</li>`)
      .join("");
    const cons = (data.cons || [])
      .map((c) => `<li>${escapeHtml(c)}</li>`)
      .join("");
    const notes = (data.notes || [])
      .map((n) => `<li>${escapeHtml(n)}</li>`)
      .join("");

    const reviewsNote = data.reviews_found
      ? ""
      : `<p class="ssr-hint ssr-warn">⚠ Trang chưa tải đủ đánh giá — thử cuộn xuống phần review rồi bấm lại.</p>`;

    return `
      <div class="ssr-header">
        <div class="ssr-eyebrow">HOÁ ĐƠN TÓM TẮT</div>
        <div class="ssr-title">${escapeHtml(data.product_name || "Sản phẩm")}</div>
        <div class="ssr-meta">
          <span>${escapeHtml(data.price || "—")}</span>
          <span class="ssr-dot">•</span>
          <span>★ ${escapeHtml(data.rating || "—")}</span>
        </div>
      </div>

      <div class="ssr-dash"></div>

      <div class="ssr-section">
        <div class="ssr-section-title">TÓM TẮT</div>
        <p class="ssr-summary">${escapeHtml(data.quick_summary || "")}</p>
      </div>

      ${reviewsNote}

      <div class="ssr-dash"></div>

      <div class="ssr-section">
        <div class="ssr-section-title ssr-good">✓ ĐƯỢC KHEN</div>
        <ul class="ssr-list">${pros || "<li class='ssr-empty'>Chưa có dữ liệu</li>"}</ul>
      </div>

      <div class="ssr-section">
        <div class="ssr-section-title ssr-bad">✗ BỊ CHÊ</div>
        <ul class="ssr-list">${cons || "<li class='ssr-empty'>Chưa có dữ liệu</li>"}</ul>
      </div>

      ${
        notes
          ? `<div class="ssr-section">
              <div class="ssr-section-title">⚠ LƯU Ý</div>
              <ul class="ssr-list">${notes}</ul>
            </div>`
          : ""
      }

      <div class="ssr-dash"></div>

      <div class="ssr-section">
        <div class="ssr-section-title">KẾT LUẬN</div>
        <p class="ssr-verdict">${escapeHtml(data.verdict || "")}</p>
      </div>

      <button class="ssr-secondary-btn" id="ssrRefresh">Tóm tắt lại</button>
      <div class="ssr-footer">Powered by Claude</div>
    `;
  }

  // Gắn lại listener cho các nút được render động (idle/refresh/retry)
  root.addEventListener("click", (e) => {
    if (e.target.id === "ssrStart" || e.target.id === "ssrRefresh") {
      runSummary(body);
    }
  });
})();

const STYLES = `
:host { all: initial; }
* { box-sizing: border-box; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }

.ssr-launcher {
  position: fixed;
  right: 20px;
  bottom: 24px;
  z-index: 2147483000;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: #16232E;
  border: 2px solid #E8432F;
  color: #F7F5F0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(0,0,0,0.28);
  transition: transform 0.15s ease;
}
.ssr-launcher:hover { transform: scale(1.06); }
.ssr-launcher-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: #E8432F; margin-bottom: 2px;
}
.ssr-launcher-label {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 11px; letter-spacing: 1px; font-weight: 700;
}

.ssr-panel {
  position: fixed;
  top: 0; right: -420px;
  width: 380px;
  max-width: 92vw;
  height: 100vh;
  z-index: 2147483000;
  transition: right 0.28s cubic-bezier(.2,.8,.2,1);
  filter: drop-shadow(-8px 0 24px rgba(0,0,0,0.25));
}
.ssr-panel.ssr-open { right: 0; }

.ssr-panel-inner {
  position: relative;
  height: 100%;
  background: #F7F5F0;
  color: #16232E;
  overflow-y: auto;
  padding: 30px 22px 26px;
  clip-path: polygon(
    0 0, 100% 0, 100% 100%, 0 100%,
    0 96%, 3% 98%, 6% 96%, 9% 98%, 12% 96%, 15% 98%, 18% 96%, 21% 98%,
    24% 96%, 27% 98%, 30% 96%, 33% 98%, 36% 96%, 39% 98%, 42% 96%, 45% 98%,
    48% 96%, 51% 98%, 54% 96%, 57% 98%, 60% 96%, 63% 98%, 66% 96%, 69% 98%,
    72% 96%, 75% 98%, 78% 96%, 81% 98%, 84% 96%, 87% 98%, 90% 96%, 93% 98%,
    96% 96%, 100% 98%, 100% 100%, 0 100%
  );
}

.ssr-close {
  position: absolute;
  top: 10px; right: 12px;
  background: none; border: none;
  font-size: 22px; line-height: 1;
  color: #16232E; cursor: pointer;
  opacity: 0.5;
}
.ssr-close:hover { opacity: 1; }

.ssr-stamp {
  position: absolute;
  top: 22px; right: 46px;
  width: 58px; height: 58px;
  border: 2px dashed #E8432F;
  border-radius: 50%;
  color: #E8432F;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.5px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  transform: rotate(-10deg);
  line-height: 1.3;
  opacity: 0.85;
}

.ssr-header { margin-top: 6px; margin-right: 70px; }
.ssr-eyebrow {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 10px;
  letter-spacing: 2px;
  color: #8A8578;
  margin-bottom: 6px;
}
.ssr-title {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}
.ssr-meta {
  margin-top: 6px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 12px;
  color: #16232E;
}
.ssr-dot { margin: 0 6px; color: #C7C2B4; }

.ssr-dash {
  border-top: 1px dashed #C7C2B4;
  margin: 16px 0;
}

.ssr-section { margin-bottom: 14px; }
.ssr-section-title {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 11px;
  letter-spacing: 1px;
  font-weight: 700;
  color: #16232E;
  margin-bottom: 6px;
}
.ssr-section-title.ssr-good { color: #1E7A4A; }
.ssr-section-title.ssr-bad { color: #E8432F; }

.ssr-summary, .ssr-verdict {
  font-size: 13.5px;
  line-height: 1.55;
}
.ssr-verdict { font-weight: 600; }

.ssr-list {
  margin: 0; padding-left: 18px;
  font-size: 13px; line-height: 1.6;
}
.ssr-list li { margin-bottom: 3px; }
.ssr-empty { color: #A6A192; font-style: italic; }

.ssr-hint {
  font-size: 12.5px;
  color: #5A564C;
  line-height: 1.5;
}
.ssr-hint.ssr-warn { color: #B8631E; }
.ssr-hint.ssr-error { color: #E8432F; }

.ssr-primary-btn, .ssr-secondary-btn {
  width: 100%;
  margin-top: 10px;
  padding: 11px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  letter-spacing: 0.5px;
}
.ssr-primary-btn {
  background: #16232E;
  color: #F7F5F0;
  border: none;
}
.ssr-primary-btn:hover { background: #263A48; }
.ssr-secondary-btn {
  background: transparent;
  color: #16232E;
  border: 1px solid #C7C2B4;
}
.ssr-secondary-btn:hover { border-color: #16232E; }

.ssr-footer {
  text-align: center;
  margin-top: 14px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 10px;
  color: #A6A192;
  letter-spacing: 1px;
}

.ssr-loading { margin: 16px 0; }
.ssr-loading-bar {
  height: 10px;
  border-radius: 4px;
  background: linear-gradient(90deg, #E9E6DC 25%, #DAD6C8 37%, #E9E6DC 63%);
  background-size: 400% 100%;
  animation: ssr-shimmer 1.2s ease-in-out infinite;
  margin-bottom: 8px;
}
.ssr-loading-bar.short { width: 60%; }
@keyframes ssr-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}
`;
