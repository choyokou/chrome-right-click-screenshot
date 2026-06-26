(() => {
  if (window.__rightClickScreenshotLoaded) {
    return;
  }

  window.__rightClickScreenshotLoaded = true;

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "startSelection") {
      startSelection(message.action);
    }

    if (message?.type === "screenshotResult") {
      showToast(message.message, message.isError);
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "copyScreenshot") {
      return false;
    }

    copyImageDataUrl(message.dataUrl)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => {
        showManualCopyButton(message.dataUrl);
        sendResponse({
          ok: true,
          needsUserGesture: true,
          error: error?.message || String(error)
        });
      });

    return true;
  });

  function startSelection(action) {
    removeExistingOverlay();

    const overlay = document.createElement("div");
    overlay.dataset.rightClickScreenshotOverlay = "true";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      cursor: "crosshair",
      background: "rgba(0, 0, 0, 0.18)",
      userSelect: "none"
    });

    const hint = document.createElement("div");
    hint.textContent = "\u62d6\u62fd\u9009\u62e9\u622a\u56fe\u533a\u57df\uff0cEsc \u53d6\u6d88";
    Object.assign(hint.style, {
      position: "fixed",
      left: "50%",
      top: "24px",
      transform: "translateX(-50%)",
      padding: "9px 12px",
      borderRadius: "6px",
      background: "rgba(20, 20, 20, 0.88)",
      color: "#fff",
      font: "13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      boxShadow: "0 8px 28px rgba(0, 0, 0, 0.3)",
      pointerEvents: "none"
    });

    const selection = document.createElement("div");
    Object.assign(selection.style, {
      position: "fixed",
      display: "none",
      border: "2px solid #2f8cff",
      background: "rgba(47, 140, 255, 0.18)",
      boxShadow: "0 0 0 99999px rgba(0, 0, 0, 0.35)",
      boxSizing: "border-box",
      pointerEvents: "none"
    });

    overlay.append(hint, selection);
    document.documentElement.appendChild(overlay);

    let startX = 0;
    let startY = 0;
    let currentRect = null;
    let dragging = false;

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        cleanup();
      }
    };

    const onMouseDown = (event) => {
      if (event.button !== 0) {
        return;
      }

      event.preventDefault();
      dragging = true;
      startX = clamp(event.clientX, 0, window.innerWidth);
      startY = clamp(event.clientY, 0, window.innerHeight);
      updateSelection(startX, startY, startX, startY);
    };

    const onMouseMove = (event) => {
      if (!dragging) {
        return;
      }

      event.preventDefault();
      updateSelection(
        startX,
        startY,
        clamp(event.clientX, 0, window.innerWidth),
        clamp(event.clientY, 0, window.innerHeight)
      );
    };

    const onMouseUp = async (event) => {
      if (!dragging) {
        return;
      }

      event.preventDefault();
      dragging = false;

      if (!currentRect || currentRect.width < 4 || currentRect.height < 4) {
        cleanup();
        return;
      }

      const rect = {
        ...currentRect,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      };
      const title = document.title;
      cleanup();

      await waitForCleanPaint();
      chrome.runtime.sendMessage({
        type: "captureSelection",
        action,
        rect,
        title
      });
    };

    function updateSelection(x1, y1, x2, y2) {
      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      const width = Math.abs(x2 - x1);
      const height = Math.abs(y2 - y1);

      currentRect = { x: left, y: top, width, height };
      Object.assign(selection.style, {
        display: "block",
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`
      });
    }

    function cleanup() {
      document.removeEventListener("keydown", onKeyDown, true);
      overlay.removeEventListener("mousedown", onMouseDown, true);
      overlay.removeEventListener("mousemove", onMouseMove, true);
      overlay.removeEventListener("mouseup", onMouseUp, true);
      overlay.remove();
    }

    document.addEventListener("keydown", onKeyDown, true);
    overlay.addEventListener("mousedown", onMouseDown, true);
    overlay.addEventListener("mousemove", onMouseMove, true);
    overlay.addEventListener("mouseup", onMouseUp, true);
  }

  function showToast(message, isError = false) {
    const oldToast = document.querySelector("[data-right-click-screenshot-toast]");
    oldToast?.remove();

    const toast = document.createElement("div");
    toast.dataset.rightClickScreenshotToast = "true";
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "2147483647",
      maxWidth: "min(420px, calc(100vw - 40px))",
      padding: "10px 12px",
      borderRadius: "6px",
      background: isError ? "rgba(170, 32, 32, 0.94)" : "rgba(24, 24, 24, 0.92)",
      color: "#fff",
      font: "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      boxShadow: "0 10px 32px rgba(0, 0, 0, 0.28)"
    });

    document.documentElement.appendChild(toast);
    window.setTimeout(() => toast.remove(), 4200);
  }

  async function copyImageDataUrl(dataUrl) {
    window.focus();

    const imageBlob = await fetch(dataUrl).then((response) => response.blob());

    try {
      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        throw new Error("Image clipboard writing is not available");
      }

      await navigator.clipboard.write([
        new ClipboardItem({
          [imageBlob.type || "image/png"]: imageBlob
        })
      ]);
    } catch (error) {
      if (copyImageWithSelection(dataUrl)) {
        return;
      }

      throw error;
    }
  }

  function copyImageWithSelection(dataUrl) {
    const holder = document.createElement("div");
    holder.contentEditable = "true";
    Object.assign(holder.style, {
      position: "fixed",
      left: "-10000px",
      top: "0",
      width: "1px",
      height: "1px",
      overflow: "hidden"
    });

    const image = document.createElement("img");
    image.src = dataUrl;
    holder.appendChild(image);
    document.body.appendChild(holder);

    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(holder);
    selection.removeAllRanges();
    selection.addRange(range);

    let copied = false;

    try {
      copied = document.execCommand("copy");
    } finally {
      selection.removeAllRanges();
      holder.remove();
    }

    return copied;
  }

  function showManualCopyButton(dataUrl) {
    document.querySelector("[data-right-click-screenshot-copy-panel]")?.remove();

    const panel = document.createElement("div");
    panel.dataset.rightClickScreenshotCopyPanel = "true";
    Object.assign(panel.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "2147483647",
      display: "flex",
      gap: "8px",
      alignItems: "center",
      padding: "10px",
      borderRadius: "6px",
      background: "rgba(24, 24, 24, 0.94)",
      color: "#fff",
      font: "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      boxShadow: "0 10px 32px rgba(0, 0, 0, 0.28)"
    });

    const label = document.createElement("span");
    label.textContent = "\u9700\u8981\u70b9\u51fb\u786e\u8ba4";

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.textContent = "\u590d\u5236\u622a\u56fe";
    Object.assign(copyButton.style, {
      border: "0",
      borderRadius: "5px",
      padding: "7px 10px",
      background: "#2f8cff",
      color: "#fff",
      cursor: "pointer",
      font: "inherit"
    });

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "\u53d6\u6d88";
    Object.assign(closeButton.style, {
      border: "1px solid rgba(255, 255, 255, 0.35)",
      borderRadius: "5px",
      padding: "7px 10px",
      background: "transparent",
      color: "#fff",
      cursor: "pointer",
      font: "inherit"
    });

    copyButton.addEventListener("click", async () => {
      try {
        await copyImageDataUrl(dataUrl);
        panel.remove();
        showToast("\u622a\u56fe\u5df2\u590d\u5236\u5230\u526a\u8d34\u677f");
      } catch (error) {
        showToast(`\u590d\u5236\u5931\u8d25\uff1a${error?.message || String(error)}`, true);
      }
    });

    closeButton.addEventListener("click", () => panel.remove());

    panel.append(label, copyButton, closeButton);
    document.documentElement.appendChild(panel);
  }

  function removeExistingOverlay() {
    document.querySelector("[data-right-click-screenshot-overlay]")?.remove();
  }

  async function waitForCleanPaint() {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => setTimeout(resolve, 80));
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }
})();
