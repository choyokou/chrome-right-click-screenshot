const fs = require("fs");
const path = require("path");

const TARGET_DIR = "C:\\Users\\choyokou\\Pictures\\Screenshots";
let pending = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  readMessages();
});

process.stdin.on("end", () => {
  process.exit(0);
});

function readMessages() {
  while (pending.length >= 4) {
    const length = pending.readUInt32LE(0);

    if (pending.length < length + 4) {
      return;
    }

    const body = pending.subarray(4, length + 4).toString("utf8");
    pending = pending.subarray(length + 4);

    Promise.resolve()
      .then(() => handleMessage(JSON.parse(body)))
      .then(sendMessage)
      .catch((error) => sendMessage({ ok: false, error: error?.message || String(error) }));
  }
}

function handleMessage(message) {
  if (message?.type !== "saveImage") {
    throw new Error("Unsupported message type");
  }

  const dataUrl = String(message.dataUrl || "");
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);

  if (!match) {
    throw new Error("Expected a PNG data URL");
  }

  fs.mkdirSync(TARGET_DIR, { recursive: true });

  const filename = sanitizeFilename(message.filename || "screenshot.png");
  const fullPath = path.resolve(TARGET_DIR, filename);
  const targetRoot = path.resolve(TARGET_DIR) + path.sep;

  if (!fullPath.startsWith(targetRoot)) {
    throw new Error("Invalid output path");
  }

  fs.writeFileSync(fullPath, Buffer.from(match[1], "base64"));
  return { ok: true, path: fullPath };
}

function sanitizeFilename(filename) {
  const cleaned = String(filename)
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

  return cleaned.endsWith(".png") ? cleaned : `${cleaned || "screenshot"}.png`;
}

function sendMessage(message) {
  const json = Buffer.from(JSON.stringify(message), "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length, 0);
  process.stdout.write(Buffer.concat([header, json]));
}
