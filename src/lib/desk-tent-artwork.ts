import QRCode from "qrcode";

export const maxPrintCount = 40;

type Batch = { id: string; label: string };
export type PrintableKit = { code: string; position: number; claimCode: string | null };

export function escapeForPrint(text: string) {
  return text.replace(/[&<>"']/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function text(x: number, y: number, content: string, size: number, fill: string, weight = 400, spacing = 0) {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="Inter,Arial,sans-serif" font-size="${size}" font-weight="${weight}" letter-spacing="${spacing}">${escapeForPrint(content)}</text>`;
}

function rect(x: number, y: number, width: number, height: number, fill: string, radius = 0) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
}

const navy = "#111e31";
const ink = "#132034";
const blue = "#245cff";
const lime = "#c5f16b";
const muted = "#526378";

function brand(x: number, y: number, inverse = false) {
  // Lucide Fingerprint used by the site's masthead.
  const paths = [
    "M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4", "M14 13.12c0 2.38 0 6.38-1 8.88",
    "M17.29 21.02c.12-.6.43-2.3.5-3.02", "M2 12a10 10 0 0 1 18-6", "M2 16h.01",
    "M21.8 16c.2-2 .131-5.354 0-6", "M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2",
    "M8.65 22c.21-.66.45-1.32.57-2", "M9 6.8a6 6 0 0 1 9 5.2v2",
  ];
  return `<g transform="translate(${x} ${y})"><g transform="rotate(-5 12 12)">${rect(0, 0, 25, 26, blue, 7)}
    <g transform="translate(3.2 3.4) scale(.79)" stroke="white" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    ${paths.map(path => `<path d="${path}"/>`).join("")}</g></g>
    <text x="32" y="19" font-family="Open Sans,Arial,sans-serif" font-size="18.3" letter-spacing="-.9" fill="${inverse ? "white" : ink}">
    <tspan font-weight="800">mycar</tspan><tspan font-weight="600">person</tspan><tspan fill="${inverse ? lime : blue}" font-weight="800">.</tspan></text></g>`;
}

export function kitReference(batch: Batch, position: number) {
  return `${batch.id.slice(0, 8).toUpperCase()} · ${String(position).padStart(4, "0")}`;
}

function qrSymbol(url: string, id: string) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" });
  const size = modules.size + 8; // Four-module quiet zone on every side.
  const runs: string[] = [];
  for (let row = 0; row < modules.size; row++) {
    let column = 0;
    while (column < modules.size) {
      const start = column;
      while (column < modules.size && modules.get(row, column)) column++;
      if (start < column) runs.push(`M${start + 4} ${row + 4}h${column - start}v1H${start + 4}z`);
      column++;
    }
  }
  return `<symbol id="${id}" viewBox="0 0 ${size} ${size}">${rect(0, 0, size, size, "white")}<path fill="${navy}" shape-rendering="crispEdges" d="${runs.join("")}"/></symbol>`;
}

function face(front: boolean, qrId: string) {
  const color = front ? "white" : ink;
  const headline = front ? ["Keep my", "contact."] : ["How was", "your visit?"];
  const detail = front ? ["Scan to save my card", "or leave a review."] : ["Share your experience,", "even if you’re still looking."];
  const footer = front ? "Your person in the car business." : "Scan to leave a review or save my card.";
  return rect(0, 0, 432, 288, front ? navy : "#edf2fa") + brand(22, 20, front) +
    text(21, 108, headline[0], front ? 42 : 40, color, 700, -1.9) +
    text(21, 151, headline[1], front ? 42 : 40, color, 700, -1.9) +
    text(23, 193, detail[0], 15, color) + text(23, 214, detail[1], 15, color) +
    rect(22, 248, 388, 1, front ? "#40536a" : "#c4cfdd") + text(22, 272, footer, 12, front ? lime : "#24489b", 700, -.2) +
    rect(257, 73, 153, 153, "white", 7) + `<use href="#${qrId}" x="260" y="76" width="147" height="147"/>`;
}

function letterSheet(title: string, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sheet" role="img" aria-label="${escapeForPrint(title)}" width="8.5in" height="11in" viewBox="0 0 612 792"><title>${escapeForPrint(title)}</title>${body}</svg>`;
}

export function tentSheet(batch: Batch, kit: Pick<PrintableKit, "code" | "position">, origin: string) {
  const qrId = "qr-" + kit.position;
  const url = origin + "/t/" + kit.code;
  const shortUrl = url.replace(/^https?:\/\//, "");
  const reference = kitReference(batch, kit.position);
  const folds = [108, 396, 684].map(y => `<path d="M72 ${y}h16 M524 ${y}h16" stroke="${blue}" stroke-width="1"/>` +
    text(38, y + 2, "FOLD", 7, muted, 700, .8)).join("");
  return letterSheet("Desk tent " + reference,
    `<defs>${qrSymbol(url, qrId)}</defs>` +
    rect(90, 25.2, 432, 82.8, "#f2f4f6") + rect(90, 684, 432, 82.8, "#f2f4f6") +
    `<g transform="translate(522 396) rotate(180)">${face(false, qrId)}</g>
    <g transform="translate(90 396)">${face(true, qrId)}</g>` +
    text(107, 59, "KIT " + reference, 12, ink, 700) + text(107, 81, shortUrl, 10, muted) +
    text(107, 718, "Trim the frame. Fold at the three side marks.", 12, ink, 700) +
    text(107, 740, "Overlap the base flaps and tape underneath.", 11, muted) +
    `<rect x="90" y="25.2" width="432" height="741.6" fill="none" stroke="#8494a6" stroke-width=".55"/>` + folds);
}

function insertCard(batch: Batch, kit: PrintableKit, origin: string, index: number) {
  const x = index % 2 ? 307 : 25;
  const y = index >= 2 ? 397 : 25;
  if (!kit.claimCode) throw new Error("Private code unavailable.");
  const secret = kit.claimCode.replace(/[-\s]/g, "").toUpperCase();
  if (!/^[0-9A-HJKMNP-TV-Z]{32}$/.test(secret)) throw new Error("Unexpected private code format.");
  const groups = secret.match(/.{4}/g)!;
  const qrId = "activate-" + kit.position;
  const activationUrl = origin + "/t/" + kit.code + "#activate=" + secret;
  const codeLine = (items: string[], top: number) =>
    `<text x="18" y="${top}" font-family="ui-monospace,monospace" font-size="14" font-weight="700" fill="${ink}">${escapeForPrint(items.join("-"))}</text>`;
  return `<g transform="translate(${x} ${y})"><rect width="280" height="370" fill="white" stroke="#aab7c8" stroke-width=".65"/>` +
    brand(16, 15) + text(16, 69, "Activate your desk tent", 19, ink, 700, -.65) +
    text(17, 92, "KIT " + kitReference(batch, kit.position), 11, blue, 700) +
    text(17, 123, "Scan this private QR.", 11, ink, 700) +
    text(17, 144, "Sign in, publish your", 11, ink) + text(17, 160, "profile, then confirm", 11, ink) +
    text(17, 176, "activation.", 11, ink) +
    text(17, 201, "Using the tent’s QR?", 10, muted) + text(17, 216, "Enter the code below.", 10, muted) +
    `<defs>${qrSymbol(activationUrl, qrId)}</defs><use href="#${qrId}" x="138" y="98" width="128" height="128"/>` +
    rect(14, 232, 252, 64, "#edf2fa", 6) + text(18, 246, "PRIVATE ACTIVATION CODE", 8, muted, 700, .7) +
    codeLine(groups.slice(0, 4), 267) + codeLine(groups.slice(4), 286) +
    text(16, 319, "Keep this insert off the customer-facing desk.", 10.7, ink, 700) +
    text(16, 341, new URL(origin).host, 10, muted) + text(16, 357, "/t/" + kit.code, 10, muted) + "</g>";
}

export function insertSheet(batch: Batch, kits: PrintableKit[], origin: string) {
  if (kits.length < 1 || kits.length > 4) throw new Error("Use one to four inserts per sheet.");
  return letterSheet("Private activation inserts", kits.map((kit, index) => insertCard(batch, kit, origin, index)).join(""));
}
