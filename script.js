const form = document.getElementById("tester-form");
const urlInput = document.getElementById("youtube-url");
const statusBox = document.getElementById("status");
const videoIdField = document.getElementById("video-id");
const testResultField = document.getElementById("test-result");
const playerShell = document.getElementById("player-shell");

let player;
let latestTestToken = 0;

function isHttpContext() {
  return window.location.protocol === "http:" || window.location.protocol === "https:";
}

function isFileContext() {
  return window.location.protocol === "file:";
}

function setStatus(kind, message) {
  statusBox.className = `status ${kind}`;
  statusBox.textContent = message;
}

function updateMeta(videoId, result) {
  videoIdField.textContent = videoId || "-";
  testResultField.textContent = result || "-";
}

function extractVideoId(rawUrl) {
  let parsed;

  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (!["youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com"].includes(host)) {
    return null;
  }

  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return /^[\w-]{11}$/.test(id) ? id : null;
  }

  const fromQuery = parsed.searchParams.get("v");
  if (/^[\w-]{11}$/.test(fromQuery || "")) {
    return fromQuery;
  }

  const parts = parsed.pathname.split("/").filter(Boolean);
  const markerIndex = parts.findIndex((part) => ["embed", "shorts", "live"].includes(part));
  if (markerIndex >= 0 && /^[\w-]{11}$/.test(parts[markerIndex + 1] || "")) {
    return parts[markerIndex + 1];
  }

  return null;
}

function ensurePlayerContainer() {
  playerShell.innerHTML = "";
  const playerContainer = document.createElement("div");
  playerContainer.id = "yt-player";
  playerShell.appendChild(playerContainer);
  return playerContainer;
}

function setNonEmbeddable(errorCode) {
  setStatus("error", `此影片不可嵌入（YouTube 錯誤碼 ${errorCode}）。`);
  updateMeta(videoIdField.textContent, "不可嵌入");
}

function setPlayerConfigError(videoId) {
  const message = isFileContext()
    ? "播放器設定錯誤（153）。請改用 http://localhost 開啟此網站，再重新測試。"
    : "播放器設定錯誤（153）。請確認以正式網域或 localhost 開啟，且未被隱私外掛阻擋 Referer。";

  setStatus("error", message);
  updateMeta(videoId, "播放器設定錯誤 (153)");
}

function runEmbedTest(videoId) {
  latestTestToken += 1;
  const token = latestTestToken;

  setStatus("testing", "測試中：正在向 YouTube 請求播放器...");
  updateMeta(videoId, "測試中");
  ensurePlayerContainer();

  if (player && typeof player.destroy === "function") {
    player.destroy();
  }

  player = new YT.Player("yt-player", {
    host: "https://www.youtube.com",
    videoId,
    playerVars: {
      autoplay: 0,
      rel: 0,
      modestbranding: 1,
      origin: isHttpContext() ? window.location.origin : undefined
    },
    events: {
      onReady: () => {
        if (token !== latestTestToken) {
          return;
        }
        setStatus("ok", "可嵌入：播放器已成功載入。");
        updateMeta(videoId, "可嵌入");
      },
      onError: (event) => {
        if (token !== latestTestToken) {
          return;
        }

        if (event.data === 101 || event.data === 150) {
          setNonEmbeddable(event.data);
          return;
        }

        if (event.data === 153) {
          setPlayerConfigError(videoId);
          return;
        }

        setStatus("error", `測試失敗，YouTube 回傳錯誤碼 ${event.data}。`);
        updateMeta(videoId, `錯誤 ${event.data}`);
      }
    }
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const videoId = extractVideoId(urlInput.value.trim());
  if (!videoId) {
    setStatus("error", "請輸入有效的 YouTube 影片連結。");
    updateMeta(null, "連結無效");
    return;
  }

  if (isFileContext()) {
    setStatus("error", "目前是以 file:// 開啟，YouTube 可能回傳 153。請改用 localhost 方式開啟。 ");
    updateMeta(videoId, "需要 localhost");
    return;
  }

  if (!window.YT || typeof window.YT.Player !== "function") {
    setStatus("error", "YouTube API 尚未載入完成，請稍後再試。");
    updateMeta(videoId, "API 未就緒");
    return;
  }

  runEmbedTest(videoId);
});

window.onYouTubeIframeAPIReady = () => {
  setStatus("neutral", "YouTube API 已就緒，請貼上影片連結開始測試。");
};
