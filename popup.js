const apiKeyInput = document.getElementById("apiKey");
const showKeyBox = document.getElementById("showKey");
const saveBtn = document.getElementById("saveBtn");
const testBtn = document.getElementById("testBtn");
const statusEl = document.getElementById("status");

init();

async function init() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  if (apiKey) apiKeyInput.value = apiKey;
}

showKeyBox.addEventListener("change", () => {
  apiKeyInput.type = showKeyBox.checked ? "text" : "password";
});

saveBtn.addEventListener("click", async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    setStatus("Vui lòng nhập API key.", "err");
    return;
  }
  await chrome.storage.local.set({ apiKey: key });
  setStatus("Đã lưu API key ✓", "ok");
});

testBtn.addEventListener("click", async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    setStatus("Vui lòng nhập API key trước.", "err");
    return;
  }
  setStatus("Đang kiểm tra…", "");
  const response = await chrome.runtime.sendMessage({
    type: "TEST_API_KEY",
    apiKey: key,
  });
  if (response?.ok) {
    setStatus("Key hợp lệ, kết nối thành công ✓", "ok");
  } else {
    setStatus(response?.error || "Không kết nối được.", "err");
  }
});

function setStatus(text, cls) {
  statusEl.textContent = text;
  statusEl.className = cls || "";
}
