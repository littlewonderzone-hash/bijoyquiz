// সনদ → ক্যানভাস → (প্রিভিউ ছবি | PDF)। সার্ভার থেকে পাওয়া payload নিয়ে ব্রাউজারেই আঁকা হয়।
import { CERT_W, CERT_H, drawCertificate } from "./certificate";
import { buildPdf, canvasToJpeg } from "./pdf";

let fontsReady = null;

const BN_RANGE = "U+0980-09FF,U+0964-0965,U+200C-200D,U+25CC";
const LATIN_RANGE = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201F,U+2022,U+2026,U+20AC,U+2122,U+2212";

/** সনদের ফন্ট (নিজস্ব সার্ভার থেকে, বাংলা ও ইংরেজি আলাদা অংশে) লোড — ক্যানভাসে আঁকার আগে সব তৈরি থাকা দরকার */
export function loadCertFonts() {
  if (!fontsReady) {
    const faces = [
      ["BQTiro", "tiro-bangla-bengali-400-normal", "400", BN_RANGE],
      ["BQTiro", "tiro-bangla-latin-400-normal", "400", LATIN_RANGE],
    ];
    const load = (family, url, weight, range) =>
      new FontFace(family, `url(${url})`, { weight, unicodeRange: range })
        .load()
        .then((f) => document.fonts.add(f))
        .catch(() => {});
    fontsReady = Promise.all([
      ...faces.map(([fam, file, w, range]) => load(fam, `/fonts/${file}.woff2`, w, range)),
      // ঐচ্ছিক: নিজের Nikosh.ttf public/fonts/-এ রাখলে সনদে সেটাই সবার আগে ব্যবহার হবে
      fetch("/fonts/Nikosh.ttf", { method: "HEAD" })
        .then((res) => (res.ok && /font|octet/i.test(res.headers.get("content-type") || "") ? load("BQNikosh", "/fonts/Nikosh.ttf", "400", "U+0000-FFFF") : null))
        .catch(() => {}),
    ]).catch(() => {});
  }
  return fontsReady;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** লোগো ও স্বাক্ষরের ছবি একবার লোড করে রাখে (অনেকগুলো সনদে বারবার লোড না করতে) */
export async function prepareAssets(payload) {
  await loadCertFonts();
  const [logo, ...sigs] = await Promise.all([
    loadImage("/images/agrodut-logo.png"),
    ...payload.signers.map((s) => (s.imageData ? loadImage(s.imageData) : Promise.resolve(null))),
  ]);
  return { logo, signers: sigs };
}

const dateText = (iso) => new Date(iso).toLocaleDateString("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "long", year: "numeric" });

export function toCertData(payload, item) {
  return {
    kind: payload.kind,
    texts: payload.texts || {},
    name: item.name,
    className: item.className,
    institution: item.institution,
    quizTitle: payload.quiz.title,
    dateText: dateText(payload.quiz.startAt),
    rank: item.rank,
    serial: item.serial,
    signers: payload.signers.map((s) => ({ name: s.name, designation: s.designation })),
  };
}

export function renderToCanvas(payload, item, assets, scale = 1) {
  const c = document.createElement("canvas");
  c.width = Math.round(CERT_W * scale);
  c.height = Math.round(CERT_H * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  drawCertificate(ctx, toCertData(payload, item), assets);
  return c;
}

/** প্রিভিউয়ের জন্য ছোট ছবি (data URL) */
export async function certificatePreviewUrl(payload, item) {
  const assets = await prepareAssets(payload);
  const c = renderToCanvas(payload, item, assets, 0.75);
  return c.toDataURL("image/jpeg", 0.88);
}

/** এক বা একাধিক সনদ নিয়ে PDF (প্রতি পাতায় একটি)। একটা হলে বেশি রেজোলিউশন। */
export async function certificatePdf(payload, items, { onProgress } = {}) {
  const assets = await prepareAssets(payload);
  const single = items.length === 1;
  const scale = single ? 1.4 : 1;
  const quality = single ? 0.93 : 0.88;
  const pages = [];
  for (let i = 0; i < items.length; i++) {
    const c = renderToCanvas(payload, items[i], assets, scale);
    pages.push(await canvasToJpeg(c, quality));
    c.width = c.height = 0; // মেমরি ফেরত
    if (onProgress) onProgress(i + 1, items.length);
    await new Promise((r) => setTimeout(r, 0)); // ব্রাউজার যেন আটকে না যায়
  }
  return buildPdf(pages);
}

export function certFileName(kind, name, extra = "") {
  const clean = String(name || "").replace(/[\\/:*?"<>|]/g, "").trim() || "সনদ";
  return `${kind === "winner" ? "সম্মাননা-সনদ" : "অংশগ্রহণ-সনদ"}-${clean}${extra}.pdf`;
}

/** স্বাক্ষরের PNG: স্বচ্ছ কিনারা কেটে, ৬৪০×২৪০-এর মধ্যে ছোট করে, ১৮০ KB-এর নিচে নামিয়ে data URL দেয় */
export async function processSignatureFile(file) {
  const url = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("ফাইল পড়া যায়নি"));
    r.readAsDataURL(file);
  });
  const img = await loadImage(url);
  if (!img) throw new Error("ছবিটি খোলা যায়নি");
  // প্রথমে আসল আকারে স্বচ্ছ-নয় এমন অংশের সীমানা খুঁজে কেটে নেওয়া
  const full = document.createElement("canvas");
  full.width = img.naturalWidth;
  full.height = img.naturalHeight;
  const fctx = full.getContext("2d");
  fctx.drawImage(img, 0, 0);
  const { data, width, height } = fctx.getImageData(0, 0, full.width, full.height);
  let minX = width, minY = height, maxX = -1, maxY = -1, opaqueCorners = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]].forEach(([x, y]) => {
    if (data[(y * width + x) * 4 + 3] > 240) opaqueCorners++;
  });
  if (maxX < 0) throw new Error("ছবিটি পুরোপুরি স্বচ্ছ — স্বাক্ষর দেখা যাচ্ছে না");
  const pad = 6;
  const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2), sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);
  let k = Math.min(1, 640 / sw, 240 / sh);
  let out = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * k));
    c.height = Math.max(1, Math.round(sh * k));
    c.getContext("2d").drawImage(full, sx, sy, sw, sh, 0, 0, c.width, c.height);
    out = c.toDataURL("image/png");
    if (out.length <= 240000) break;
    k *= 0.75;
  }
  return { dataUrl: out, hasBackground: opaqueCorners >= 3 };
}
