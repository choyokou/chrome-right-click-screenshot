# Chrome Right Click Screenshot

This unpacked Chrome extension adds a right-click screenshot menu:

- Webpage screenshot > Select area and save
- Webpage screenshot > Select area and copy

The selected area is cropped from the current visible viewport.
For copy, Chrome may require a focused user action. If automatic copying is blocked, click the small Copy screenshot button that appears in the lower-right corner of the page.

## Install the Chrome extension

1. Open Chrome:

```text
chrome://extensions/
```

2. Turn on Developer mode.
3. Click Load unpacked.
4. Select this folder:

```text
C:\Users\choyokou\Documents\Codex\2026-06-24\bang\outputs\chrome-right-click-screenshot
```

## Install exact local saving

Chrome extensions cannot silently save to arbitrary absolute paths by themselves. To save directly to:

```text
C:\Users\choyokou\Pictures\Screenshots
```

run this PowerShell script once:

```text
C:\Users\choyokou\Documents\Codex\2026-06-24\bang\outputs\chrome-right-click-screenshot\native-host\install.ps1
```

After installing, reload the extension in `chrome://extensions/`.

If the native helper is not installed, the save action falls back to Chrome's normal downloads folder under `Screenshots/`.

## Notes

Chrome blocks screenshot capture on internal pages such as `chrome://extensions/`.

If you update files in this folder, open `chrome://extensions/` and click Reload on this extension before testing again.
