const HOST_NAME = "com.codex.right_click_screenshot";
const MENU_ROOT = "screenshot-root";
const MENU_SAVE = "screenshot-select-save";
const MENU_COPY = "screenshot-select-copy";

chrome.runtime.onInstalled.addListener(createMenus);
chrome.runtime.onStartup.addListener(createMenus);

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ROOT,
      title: "\u7f51\u9875\u622a\u56fe",
      contexts: ["all"]
    });

    chrome.contextMenus.create({
      id: MENU_SAVE,
      parentId: MENU_ROOT,
      title: "\u9009\u62e9\u533a\u57df\u5e76\u4fdd\u5b58",
      contexts: ["all"]
    });

    chrome.contextMenus.create({
      id: MENU_COPY,
      parentId: MENU_ROOT,
      title: "\u9009\u62e9\u533a\u57df\u5e76\u590d\u5236",
      contexts: ["all"]
    });
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id || !tab.windowId) {
    return;
  }

  const actionByMenu = {
    [MENU_SAVE]: "save",
    [MENU_COPY]: "copy"
  };
  const action = actionByMenu[info.menuItemId];

  if (!action) {
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    await chrome.tabs.sendMessage(tab.id, {
      type: "startSelection",
      action
    });
  } catch (error) {
    console.error("Could not start screenshot selection:", error);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target === "offscreen") {
    return false;
  }

  if (message?.type !== "captureSelection") {
    return false;
  }

  handleCaptureSelection(message, sender.tab)
    .then(sendResponse)
    .catch((error) => {
      console.error("Screenshot failed:", error);
      notifyTab(sender.tab?.id, `\u622a\u56fe\u5931\u8d25\uff1a${formatError(error)}`, true);
      sendResponse({ ok: false, error: formatError(error) });
    });

  return true;
});

async function handleCaptureSelection(message, tab) {
  if (!tab?.id || !tab.windowId) {
    throw new Error("Missing active tab");
  }

  await sleep(80);
  const visibleDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png"
  });

  const croppedDataUrl = await cropSelection(visibleDataUrl, message.rect);

  if (message.action === "copy") {
    const copyResult = await copyImageToClipboard(croppedDataUrl, tab.id);

    if (copyResult.needsUserGesture) {
      notifyTab(tab.id, "\u8bf7\u70b9\u51fb\u9875\u9762\u53f3\u4e0b\u89d2\u7684\u590d\u5236\u6309\u94ae\u5b8c\u6210\u622a\u56fe\u590d\u5236");
      return { ok: true, needsUserGesture: true };
    }

    notifyTab(tab.id, "\u622a\u56fe\u5df2\u590d\u5236\u5230\u526a\u8d34\u677f");
    return { ok: true, copied: true };
  }

  const filename = `${buildFilename(message.title || tab.title)}.png`;
  const nativeResult = await tryNativeSave(croppedDataUrl, filename);

  if (nativeResult.ok) {
    notifyTab(tab.id, `\u622a\u56fe\u5df2\u4fdd\u5b58\uff1a${nativeResult.path}`);
    return { ok: true, path: nativeResult.path };
  }

  const downloadId = await chrome.downloads.download({
    url: croppedDataUrl,
    filename: `Screenshots/${filename}`,
    saveAs: false
  });

  notifyTab(
    tab.id,
    "\u672c\u5730\u4fdd\u5b58\u52a9\u624b\u672a\u5b89\u88c5\uff0c\u5df2\u6539\u4e3a\u4fdd\u5b58\u5230 Chrome \u4e0b\u8f7d\u76ee\u5f55"
  );
  return { ok: true, downloadId, fallback: true, nativeError: nativeResult.error };
}

async function cropSelection(dataUrl, rect) {
  const imageBlob = await fetch(dataUrl).then((response) => response.blob());
  const bitmap = await createImageBitmap(imageBlob);
  const scaleX = bitmap.width / rect.viewportWidth;
  const scaleY = bitmap.height / rect.viewportHeight;
  const sx = clamp(Math.round(rect.x * scaleX), 0, bitmap.width - 1);
  const sy = clamp(Math.round(rect.y * scaleY), 0, bitmap.height - 1);
  const sw = clamp(Math.round(rect.width * scaleX), 1, bitmap.width - sx);
  const sh = clamp(Math.round(rect.height * scaleY), 1, bitmap.height - sy);

  const canvas = new OffscreenCanvas(sw, sh);
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);

  const croppedBlob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(croppedBlob);
}

async function copyImageToClipboard(dataUrl, tabId) {
  const result = await chrome.tabs.sendMessage(tabId, {
    type: "copyScreenshot",
    dataUrl
  });

  if (result?.ok || result?.needsUserGesture) {
    return result;
  }

  if (!result?.ok) {
    throw new Error(result?.error || "Could not copy screenshot");
  }
}

async function tryNativeSave(dataUrl, filename) {
  try {
    const response = await chrome.runtime.sendNativeMessage(HOST_NAME, {
      type: "saveImage",
      dataUrl,
      filename
    });

    if (response?.ok) {
      return response;
    }

    return { ok: false, error: response?.error || "Native host did not save the file" };
  } catch (error) {
    return { ok: false, error: formatError(error) };
  }
}

function notifyTab(tabId, message, isError = false) {
  if (!tabId) {
    return;
  }

  chrome.tabs
    .sendMessage(tabId, {
      type: "screenshotResult",
      message,
      isError
    })
    .catch(() => {});
}

function buildFilename(title) {
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace("Z", "");

  const safeTitle = (title || "page")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80) || "page";

  return `${safeTitle}_${timestamp}`;
}

function formatError(error) {
  return error?.message || String(error);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = "";

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`;
}
