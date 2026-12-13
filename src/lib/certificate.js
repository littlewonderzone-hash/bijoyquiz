// বিজয় দিবসের থিমে সনদপত্র (সার্টিফিকেট) আঁকার কোড — শুধু ক্যানভাস 2D API ব্যবহার করা হয়েছে।
// এটা ব্রাউজারে (প্রিভিউ/PDF) এবং Node-এ (টেস্ট) একইভাবে চলে। আকার: A4 ল্যান্ডস্কেপ, ১৭৫৪×১২৪০ একক (১৫০ dpi)।

export const CERT_W = 1754;
export const CERT_H = 1240;

const GREEN = "#064b36";
const GREEN_DARK = "#03291d";
const RED = "#c8102e";
const GOLD = "#e9a820";
const GOLD_DARK = "#b9810f";
const PAPER = "#fbf4e4";
const INK = "#1b2a22";

// সনদের সব লেখা Tiro Bangla-য় (তীক্ষ্ণ, হালকা ওজনের — গোল-গোল/মোটা নয়)। public/fonts/Nikosh.ttf দিলে সেটাই সবার আগে ব্যবহার হয়।
export const SERIF = '"BQNikosh", "BQTiro", "Tiro Bangla", serif';
export const SANS = SERIF; // সব লেখাতেই Tiro Bangla

/** সনদের ডিফল্ট লেখা — অ্যাডমিন প্যানেল থেকে বদলানো যায়। {quiz} {rank} {name} {class} {institution} বসানো যায়; **মোটা** লেখা দুই তারা দিয়ে */
export const DEFAULT_TEXTS = {
  orgName: "অগ্রদূত",
  titleParticipation: "অংশগ্রহণ সনদ",
  titleWinner: "সম্মাননা সনদ",
  ribbon: "{quiz}  ·  মহান বিজয় দিবস",
  lead: "এই মর্মে প্রত্যয়ন করা যাচ্ছে যে",
  bodyParticipation: "মহান বিজয় দিবস উপলক্ষে অগ্রদূত আয়োজিত “{quiz}” অনলাইন লাইভ কুইজে **সফলভাবে অংশগ্রহণ** করেছে। তার এই আগ্রহ ও উদ্যমের জন্য আমরা আন্তরিক অভিনন্দন ও শুভকামনা জানাই।",
  bodyWinner: "মহান বিজয় দিবস উপলক্ষে অগ্রদূত আয়োজিত “{quiz}” অনলাইন লাইভ কুইজে অসাধারণ দক্ষতায় **{rank} স্থান** অর্জন করে বিজয়ীর গৌরব লাভ করেছে। তার এই কৃতিত্বের জন্য আমরা আন্তরিক অভিনন্দন ও শুভকামনা জানাই।",
};

function fillText(tpl, data) {
  return String(tpl)
    .replace(/\{quiz\}/g, data.quizTitle || "")
    .replace(/\{rank\}/g, data.rank ? rankWord(data.rank) : "")
    .replace(/\{name\}/g, data.name || "")
    .replace(/\{class\}/g, data.className || "")
    .replace(/\{institution\}/g, data.institution || "");
}

/** "আগে **মোটা** পরে" → [{t},{t,bold}] */
function templateParts(str, boldColor) {
  return str.split("**").map((t, i) => (i % 2 ? { t, bold: true, color: boldColor } : { t })).filter((p) => p.t);
}

const BN = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
export const bnDigits = (v) => String(v).replace(/[0-9]/g, (d) => BN[+d]);

const RANK_WORDS = ["", "প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম"];
export const rankWord = (r) => RANK_WORDS[r] || `${bnDigits(r)}তম`;

/* ---------------- ছোট ছোট আঁকার সহায়ক ---------------- */

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function star(ctx, x, y, r1, r2, n, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = rot + (i * Math.PI) / n;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** নানা ছাঁচের পাপড়ি/পাতা: (cx,cy) থেকে angle দিকে len লম্বা, wid চওড়া */
function leaf(ctx, cx, cy, angle, len, wid) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.closePath();
  ctx.restore();
}

function withLeaf(ctx, cx, cy, angle, len, wid, fill, stroke, lw) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** শাপলা — বাংলাদেশের জাতীয় ফুল */
function shapla(ctx, x, y, s) {
  const petals = [-72, -48, -24, 0, 24, 48, 72];
  // পেছনের পাপড়ি
  petals.forEach((deg) => withLeaf(ctx, x, y, (-90 + deg) * (Math.PI / 180), s * 0.95, s * 0.2, "#f3ecd6", GREEN, 2.5));
  // সামনের পাপড়ি
  [-60, -30, 0, 30, 60].forEach((deg) => withLeaf(ctx, x, y, (-90 + deg) * (Math.PI / 180), s * 0.78, s * 0.19, "#fffdf6", GREEN, 2.5));
  // মাঝের হলুদ রেণু
  circle(ctx, x, y - s * 0.12, s * 0.09);
  ctx.fillStyle = GOLD;
  ctx.fill();
  // পাতা
  withLeaf(ctx, x - s * 0.1, y + s * 0.02, Math.PI * 0.93, s * 0.8, s * 0.17, "#2f7d4f", GREEN, 2);
  withLeaf(ctx, x + s * 0.1, y + s * 0.02, Math.PI * 0.07, s * 0.8, s * 0.17, "#2f7d4f", GREEN, 2);
}

function flag(ctx, x, y, w) {
  const h = (w * 6) / 10;
  // দণ্ড
  ctx.fillStyle = "#6b5a3a";
  ctx.fillRect(x - 7, y - 14, 8, h + 90);
  circle(ctx, x - 3, y - 18, 8);
  ctx.fillStyle = GOLD;
  ctx.fill();
  // পতাকা (সামান্য ঢেউ)
  ctx.beginPath();
  ctx.moveTo(x + 1, y);
  ctx.bezierCurveTo(x + w * 0.3, y - 14, x + w * 0.65, y + 14, x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.bezierCurveTo(x + w * 0.65, y + h + 14, x + w * 0.3, y + h - 14, x + 1, y + h);
  ctx.closePath();
  ctx.fillStyle = "#006a4e";
  ctx.fill();
  ctx.strokeStyle = GREEN_DARK;
  ctx.lineWidth = 2;
  ctx.stroke();
  circle(ctx, x + w * 0.45, y + h / 2, h * 0.3);
  ctx.fillStyle = "#f42a41";
  ctx.fill();
}

/** জাতীয় স্মৃতিসৌধের ছায়া */
function memorial(ctx, cx, baseY, scale, fill, stroke) {
  const tri = (x1, x2, top) => {
    ctx.beginPath();
    ctx.moveTo(cx + x1 * scale, baseY);
    ctx.lineTo(cx + ((x1 + x2) / 2) * scale, baseY - top * scale);
    ctx.lineTo(cx + x2 * scale, baseY);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };
  tri(-330, -190, 150);
  tri(190, 330, 150);
  tri(-250, -70, 230);
  tri(70, 250, 230);
  tri(-120, 120, 330);
}

/** ধাতব সোনালি গ্রেডিয়েন্ট */
function metal(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#fbe08a");
  g.addColorStop(0.28, "#e9a820");
  g.addColorStop(0.55, "#b9810f");
  g.addColorStop(0.78, "#f3cf6b");
  g.addColorStop(1, "#c8921a");
  return g;
}

/** গোল সিল (র‍্যাঙ্ক/অংশগ্রহণ): রশ্মি, ঢেউখেলানো ধাতব ধার, ভেতরে লেখা */
function seal(ctx, x, y, r, main, label, sub, stars) {
  // ফিতা
  [-1, 1].forEach((d) => {
    ctx.beginPath();
    ctx.moveTo(x + d * r * 0.25, y + r * 0.6);
    ctx.lineTo(x + d * r * 0.88, y + r * 1.8);
    ctx.lineTo(x + d * r * 0.48, y + r * 1.6);
    ctx.lineTo(x + d * r * 0.22, y + r * 1.88);
    ctx.lineTo(x, y + r * 0.9);
    ctx.closePath();
    ctx.fillStyle = main;
    ctx.fill();
    ctx.strokeStyle = metal(ctx, x - r, y, x + r, y + r * 2);
    ctx.lineWidth = 3.5;
    ctx.stroke();
  });
  // রশ্মি
  ctx.fillStyle = "rgba(233,168,32,0.30)";
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * 1.28, a0, a0 + Math.PI / 24);
    ctx.closePath();
    ctx.fill();
  }
  // ঢেউখেলানো ধার
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.09);
    ctx.fillStyle = metal(ctx, x - r, y - r, x + r, y + r);
    ctx.fill();
  }
  circle(ctx, x, y, r);
  ctx.fillStyle = metal(ctx, x - r, y - r, x + r, y + r);
  ctx.fill();
  circle(ctx, x, y, r * 0.87);
  ctx.fillStyle = main;
  ctx.fill();
  const inner = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 0.85);
  inner.addColorStop(0, "rgba(255,255,255,0.28)");
  inner.addColorStop(1, "rgba(0,0,0,0.18)");
  circle(ctx, x, y, r * 0.87);
  ctx.fillStyle = inner;
  ctx.fill();
  circle(ctx, x, y, r * 0.78);
  ctx.strokeStyle = "#f6d77a";
  ctx.lineWidth = 3;
  ctx.stroke();
  // ওপরের তারা
  const sc = stars || 1;
  for (let i = 0; i < sc; i++) {
    star(ctx, x + (i - (sc - 1) / 2) * r * 0.26, y - r * 0.52, r * 0.12, r * 0.05, 5);
    ctx.fillStyle = "#f6d77a";
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fffaf0";
  ctx.font = `400 ${Math.round(r * 0.4)}px ${SERIF}`;
  ctx.fillText(label, x, y + r * 0.08);
  ctx.font = `400 ${Math.round(r * 0.21)}px ${SANS}`;
  ctx.fillStyle = "#f6d77a";
  ctx.fillText(sub, x, y + r * 0.48);
  ctx.textBaseline = "alphabetic";
}

function laurel(ctx, x, y, r) {
  // সিলের দুই পাশে বৃত্তচাপ ধরে পাতা — নিচ থেকে উপরের দিকে মুখ করা
  [-1, 1].forEach((d) => {
    for (let i = 0; i < 9; i++) {
      const alpha = ((155 - i * 15) * Math.PI) / 180; // শীর্ষ থেকে মাপা কোণ: নিচ (155°) → ওপর (35°)
      const px = x + d * r * Math.sin(alpha);
      const py = y - r * Math.cos(alpha);
      // গতির দিক (ওপরের দিকে) + সামান্য বাইরে হেলানো
      const dirX = -d * Math.cos(alpha) * -1 * -1;
      const ang = Math.atan2(-Math.sin(alpha), d * -Math.cos(alpha)) + d * 0.55;
      void dirX;
      withLeaf(ctx, px, py, ang, r * 0.3, r * 0.085, i % 2 ? "#2f7d4f" : "#3f9a63", GREEN, 1.5);
    }
  });
}


/* ---------------- লেখা ---------------- */

function setFont(ctx, weight, px, family) {
  ctx.font = `${weight} ${Math.round(px)}px ${family}`;
}

/** maxW-এর মধ্যে আঁটানোর জন্য ফন্ট ছোট করে লেখে */
function fitText(ctx, text, x, y, weight, px, family, maxW, minPx = 22) {
  let size = px;
  setFont(ctx, weight, size, family);
  while (ctx.measureText(text).width > maxW && size > minPx) {
    size -= 2;
    setFont(ctx, weight, size, family);
  }
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

/** রং/মোটা-সরু মেশানো অনুচ্ছেদ: parts = [{t, bold, color}]; মাঝ-সারিবদ্ধ, শব্দ ধরে ভাঙে */
function richParagraph(ctx, parts, cx, y, maxW, lineH, px) {
  const tokens = [];
  parts.forEach((p) => {
    String(p.t)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((w) => tokens.push({ w, bold: !!p.bold, color: p.color || INK }));
  });
  const fontFor = (tk) => `400 ${px}px ${tk.bold ? SERIF : SANS}`;
  const lines = [];
  let cur = [];
  let curW = 0;
  tokens.forEach((tk) => {
    ctx.font = fontFor(tk);
    const w = ctx.measureText(tk.w).width;
    const sp = ctx.measureText(" ").width;
    if (cur.length && curW + sp + w > maxW) {
      lines.push({ items: cur, w: curW });
      cur = [];
      curW = 0;
    }
    curW += (cur.length ? sp : 0) + w;
    cur.push({ ...tk, width: w, sp });
  });
  if (cur.length) lines.push({ items: cur, w: curW });
  ctx.textAlign = "left";
  lines.forEach((ln, i) => {
    let x = cx - ln.w / 2;
    ln.items.forEach((tk, j) => {
      ctx.font = fontFor(tk);
      ctx.fillStyle = tk.color;
      ctx.fillText(tk.w, x, y + i * lineH);
      x += tk.width + (j < ln.items.length - 1 ? tk.sp : 0);
    });
  });
  return lines.length;
}

/** ছবি (signature) বক্সের ভেতরে অনুপাত ঠিক রেখে বসায়, নিচের মাঝ-বিন্দুতে */
function drawContained(ctx, img, cx, bottom, maxW, maxH) {
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih) return;
  const k = Math.min(maxW / iw, maxH / ih);
  const w = iw * k;
  const h = ih * k;
  ctx.drawImage(img, cx - w / 2, bottom - h, w, h);
}

/* ---------------- নতুন সাজ: সূর্যরশ্মি, বান্টিং, ফিতা-ব্যানার, লেস-বর্ডার ---------------- */

function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** পতাকার সারি (বান্টিং) — ফ্রেমের ওপরে ঝোলানো */
function bunting(ctx, x0, x1, y, sag, skipFrom, skipTo) {
  const pt = (t) => {
    const x = x0 + (x1 - x0) * t;
    const yy = y + 4 * sag * t * (1 - t);
    return [x, yy];
  };
  ctx.strokeStyle = "#7a6a3a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const [x, yy] = pt(i / 60);
    if (i === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  const colors = [GREEN, RED, GOLD, "#0b7a57", "#e23a52", "#f3cf6b"];
  const n = 26;
  for (let i = 1; i < n; i++) {
    const [x, yy] = pt(i / n);
    if (x > skipFrom && x < skipTo) continue;
    const c = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 17, yy);
    ctx.lineTo(x + 17, yy);
    ctx.lineTo(x, yy + 44);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    star(ctx, x, yy + 15, 6, 2.6, 5);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fill();
  }
}

/** ফিতার ব্যানার (দুই প্রান্তে ভাঁজ ও V-কাটা) */
function ribbon(ctx, cx, cy, w, h, fill, text, font, textColor) {
  const tail = 56;
  // পেছনের লেজ
  [-1, 1].forEach((d) => {
    const xo = cx + d * (w / 2 - 4);
    ctx.beginPath();
    ctx.moveTo(xo, cy - h / 2 + 12);
    ctx.lineTo(xo + d * tail, cy - h / 2 + 12);
    ctx.lineTo(xo + d * (tail - 22), cy + 12);
    ctx.lineTo(xo + d * tail, cy + h / 2 + 12);
    ctx.lineTo(xo, cy + h / 2 + 12);
    ctx.closePath();
    ctx.fillStyle = "#04301f";
    ctx.fill();
    ctx.strokeStyle = metal(ctx, xo, cy, xo + d * tail, cy);
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  // ভাঁজের ছায়া
  [-1, 1].forEach((d) => {
    const xo = cx + d * (w / 2);
    ctx.beginPath();
    ctx.moveTo(xo, cy + h / 2);
    ctx.lineTo(xo - d * 26, cy + h / 2);
    ctx.lineTo(xo, cy + h / 2 + 12);
    ctx.closePath();
    ctx.fillStyle = "#021c12";
    ctx.fill();
  });
  // মূল পটি
  const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  g.addColorStop(0, "#0b7a57");
  g.addColorStop(0.5, fill);
  g.addColorStop(1, "#04301f");
  ctx.fillStyle = g;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeStyle = metal(ctx, cx - w / 2, cy, cx + w / 2, cy);
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - w / 2 + 6, cy - h / 2 + 6, w - 12, h - 12);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = textColor;
  ctx.font = font;
  ctx.fillText(text, cx, cy + 2);
  ctx.textBaseline = "alphabetic";
}

/** লেসের মতো অর্ধবৃত্তের বর্ডার (ফ্রেমের ভেতরে) */
function laceBorder(ctx, inset, W, H) {
  const r = 11;
  ctx.strokeStyle = "rgba(185,129,15,0.75)";
  ctx.lineWidth = 2;
  for (let x = inset + 70; x < W - inset - 60; x += r * 2) {
    ctx.beginPath();
    ctx.arc(x, inset, r, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, H - inset, r, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  for (let y = inset + 70; y < H - inset - 60; y += r * 2) {
    ctx.beginPath();
    ctx.arc(inset, y, r, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - inset, y, r, Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();
  }
}

/** কোণার অলংকরণ: পাপড়িযুক্ত পদক + ফিলিগ্রি চাপ */
function cornerRosette(ctx, x, y, sx, sy) {
  // ফিলিগ্রি চাপ
  ctx.strokeStyle = "rgba(185,129,15,0.65)";
  ctx.lineWidth = 2.5;
  [96, 118, 140].forEach((rr, i) => {
    ctx.beginPath();
    ctx.arc(x, y, rr, sx > 0 ? 0 : Math.PI / 2, sx > 0 ? Math.PI / 2 : Math.PI);
    ctx.save();
    ctx.restore();
    if (sy < 0) {
      ctx.stroke();
      return;
    }
    ctx.stroke();
    void i;
  });
  // পাপড়ি
  for (let i = 0; i < 16; i++) {
    withLeaf(ctx, x, y, (i / 16) * Math.PI * 2, 58, 12.5, i % 2 ? "#f6d77a" : "#e9a820", "#b9810f", 1.5);
  }
  circle(ctx, x, y, 48);
  ctx.fillStyle = metal(ctx, x - 48, y - 48, x + 48, y + 48);
  ctx.fill();
  circle(ctx, x, y, 40);
  ctx.fillStyle = RED;
  ctx.fill();
  const hl = ctx.createRadialGradient(x - 12, y - 14, 4, x, y, 40);
  hl.addColorStop(0, "rgba(255,255,255,0.35)");
  hl.addColorStop(1, "rgba(0,0,0,0.2)");
  circle(ctx, x, y, 40);
  ctx.fillStyle = hl;
  ctx.fill();
  star(ctx, x, y, 25, 10, 8, 0);
  ctx.fillStyle = "#fffaf0";
  ctx.fill();
  circle(ctx, x, y, 6);
  ctx.fillStyle = RED;
  ctx.fill();
}

/* ---------------- মূল সনদ ---------------- */

/**
 * data: { kind: "participation" | "winner", name, className, institution, quizTitle, dateText, rank, serial, signers: [{name, designation}] }
 * imgs: { logo, signers: [Image|null, ...] }
 */
export function drawCertificate(ctx, data, imgs) {
  const W = CERT_W;
  const H = CERT_H;
  const winner = data.kind === "winner";
  const cx = W / 2;
  const T = { ...DEFAULT_TEXTS };
  Object.entries(data.texts || {}).forEach(([k, v]) => {
    if (typeof v === "string" && v.trim()) T[k] = v;
  });

  /* ১) কাগজ, দানা, আলো */
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const rnd = seeded(2026);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(120,90,40,${0.02 + rnd() * 0.04})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
  ctx.fillStyle = "rgba(6,75,54,0.05)";
  for (let y = 44; y < H; y += 32) for (let x = 44; x < W; x += 32) ctx.fillRect(x, y, 2, 2);
  const glow = ctx.createRadialGradient(cx, H * 0.5, 60, cx, H * 0.5, 800);
  glow.addColorStop(0, "rgba(255,255,250,0.85)");
  glow.addColorStop(0.5, "rgba(251,244,228,0.0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // উদীয়মান সূর্যের রশ্মি (নিচের মাঝ থেকে ছড়ানো) ও বড় লাল সূর্য
  ctx.save();
  ctx.beginPath();
  ctx.rect(80, 80, W - 160, H - 160);
  ctx.clip();
  const sunX = cx;
  const sunY = H - 150;
  for (let i = 0; i < 28; i++) {
    const a0 = Math.PI + (i / 28) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.arc(sunX, sunY, 1100, a0, a0 + Math.PI / 56);
    ctx.closePath();
    ctx.fillStyle = "rgba(233,168,32,0.075)";
    ctx.fill();
  }
  circle(ctx, sunX, sunY, 300);
  const sunG = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 300);
  sunG.addColorStop(0, "rgba(200,16,46,0.20)");
  sunG.addColorStop(1, "rgba(200,16,46,0.05)");
  ctx.fillStyle = sunG;
  ctx.fill();
  ctx.restore();

  // "বিজয়" জলছাপ
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(6,75,54,0.03)";
  setFont(ctx, 400, 440, SERIF);
  ctx.fillText("বিজয়", cx, H * 0.55 + 140);

  // স্মৃতিসৌধ (সূর্যের সামনে)
  memorial(ctx, cx, H - 92, 1.15, "rgba(6,75,54,0.085)", null);
  ctx.fillStyle = "rgba(6,75,54,0.08)";
  ctx.fillRect(100, H - 92, W - 200, 12);

  // কোণার অন্ধকার ভিনিয়েট
  const vg = ctx.createRadialGradient(cx, H / 2, H * 0.5, cx, H / 2, H * 1.0);
  vg.addColorStop(0, "rgba(6,75,54,0)");
  vg.addColorStop(1, "rgba(6,75,54,0.10)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  /* ২) ফ্রেম */
  ctx.lineWidth = 26;
  ctx.strokeStyle = GREEN;
  ctx.strokeRect(41, 41, W - 82, H - 82);
  ctx.lineWidth = 5;
  ctx.strokeStyle = metal(ctx, 0, 0, W, H);
  ctx.strokeRect(63, 63, W - 126, H - 126);
  ctx.lineWidth = 2;
  ctx.strokeStyle = RED;
  ctx.strokeRect(74, 74, W - 148, H - 148);
  laceBorder(ctx, 86, W, H);
  ctx.fillStyle = metal(ctx, 0, 0, W, 0);
  for (let x = 120; x < W - 100; x += 46) {
    circle(ctx, x, 41, 4.4);
    ctx.fill();
    circle(ctx, x, H - 41, 4.4);
    ctx.fill();
  }
  for (let y = 120; y < H - 100; y += 46) {
    circle(ctx, 41, y, 4.4);
    ctx.fill();
    circle(ctx, W - 41, y, 4.4);
    ctx.fill();
  }
  cornerRosette(ctx, 80, 80, 1, 1);
  cornerRosette(ctx, W - 80, 80, -1, 1);
  cornerRosette(ctx, 80, H - 80, 1, -1);
  cornerRosette(ctx, W - 80, H - 80, -1, -1);

  /* ৩) বান্টিং + লোগো */
  bunting(ctx, 170, W - 170, 98, 40, cx - 130, cx + 130);

  const logoY = 210;
  // সোনালি আভা
  const lg = ctx.createRadialGradient(cx, logoY, 70, cx, logoY, 130);
  lg.addColorStop(0, "rgba(233,168,32,0.35)");
  lg.addColorStop(1, "rgba(233,168,32,0)");
  circle(ctx, cx, logoY, 130);
  ctx.fillStyle = lg;
  ctx.fill();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * 83, logoY + Math.sin(a) * 83, 4.3);
    ctx.fillStyle = metal(ctx, cx - 90, logoY - 90, cx + 90, logoY + 90);
    ctx.fill();
  }
  circle(ctx, cx, logoY, 76);
  ctx.fillStyle = metal(ctx, cx - 76, logoY - 76, cx + 76, logoY + 76);
  ctx.fill();
  circle(ctx, cx, logoY, 69);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  if (imgs.logo) {
    ctx.save();
    circle(ctx, cx, logoY, 66);
    ctx.clip();
    ctx.drawImage(imgs.logo, cx - 66, logoY - 66, 132, 132);
    ctx.restore();
  }
  // দুই পাশে পতাকা ও শাপলা
  flag(ctx, cx - 335, logoY - 12, 118);
  shapla(ctx, cx + 262, logoY + 62, 78);
  shapla(ctx, cx + 350, logoY + 72, 56);

  ctx.textAlign = "center";
  ctx.fillStyle = GREEN;
  fitText(ctx, T.orgName, cx, 334, 400, 40, SERIF, 520, 22);

  /* ৪) শিরোনাম */
  ctx.save();
  const tg = ctx.createLinearGradient(cx - 380, 380, cx + 380, 440);
  tg.addColorStop(0, "#8f0a20");
  tg.addColorStop(0.5, "#d2142f");
  tg.addColorStop(1, "#8f0a20");
  ctx.fillStyle = tg;
  setFont(ctx, 400, 108, SERIF);
  ctx.shadowColor = "rgba(185,129,15,0.65)";
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;
  fitText(ctx, winner ? T.titleWinner : T.titleParticipation, cx, 428, 400, 108, SERIF, 980, 48);
  ctx.restore();

  // অলংকৃত রেখা
  [-1, 1].forEach((d) => {
    ctx.strokeStyle = metal(ctx, cx, 0, cx + d * 330, 0);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + d * 38, 456);
    ctx.lineTo(cx + d * 330, 456);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + d * 38, 463);
    ctx.lineTo(cx + d * 300, 463);
    ctx.stroke();
    circle(ctx, cx + d * 348, 456, 7);
    ctx.fillStyle = RED;
    ctx.fill();
    circle(ctx, cx + d * 372, 456, 4);
    ctx.fillStyle = GOLD;
    ctx.fill();
  });
  star(ctx, cx, 458, 26, 11, 8, 0);
  ctx.fillStyle = metal(ctx, cx - 26, 430, cx + 26, 486);
  ctx.fill();

  ribbon(ctx, cx, 512, 700, 46, "#064b36", fillText(T.ribbon, data), `400 31px ${SANS}`, "#fff3c9");

  /* ৫) দুই পাশ: পতাকা + সিল */
  const sealY = 640;
  if (winner) {
    laurel(ctx, W - 250, sealY + 6, 128);
    seal(ctx, W - 250, sealY, 92, RED, rankWord(data.rank), "স্থান", 3);
  } else {
    seal(ctx, W - 250, sealY, 92, GREEN, "অংশ", "গ্রহণ", 1);
  }
  flag(ctx, 175, sealY - 62, 150);
  shapla(ctx, 222, sealY + 190, 62);

  /* ৬) প্রাপকের তথ্য */
  ctx.textAlign = "center";
  ctx.fillStyle = "#3b4a42";
  fitText(ctx, T.lead, cx, 600, 400, 34, SANS, 1100, 20);

  // নাম (হালকা এমবস)
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  fitText(ctx, data.name, cx + 2, 696, 400, 90, SERIF, 1040, 40);
  ctx.fillStyle = GREEN;
  const nameW = fitText(ctx, data.name, cx, 694, 400, 90, SERIF, 1040, 40);
  const ux = Math.max(320, nameW + 150);
  const grad = ctx.createLinearGradient(cx - ux / 2, 0, cx + ux / 2, 0);
  grad.addColorStop(0, "rgba(233,168,32,0)");
  grad.addColorStop(0.2, "#e9a820");
  grad.addColorStop(0.5, "#fbe08a");
  grad.addColorStop(0.8, "#e9a820");
  grad.addColorStop(1, "rgba(233,168,32,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - ux / 2, 714, ux, 4);
  star(ctx, cx, 716, 9, 4, 4, 0);
  ctx.fillStyle = RED;
  ctx.fill();

  ctx.fillStyle = "#33433a";
  fitText(ctx, `${data.className} শ্রেণি  ·  ${data.institution}`, cx, 764, 400, 35, SANS, 1180, 22);

  const parts = templateParts(fillText(winner ? T.bodyWinner : T.bodyParticipation, data), winner ? RED : GREEN);
  richParagraph(ctx, parts, cx, 826, 1150, 47, 31);

  /* ৭) স্বাক্ষর */
  const signers = (data.signers || []).slice(0, 3);
  const lineY = H - 214;
  const xs = signers.length <= 1 ? [cx] : signers.length === 2 ? [W * 0.31, W * 0.69] : [W * 0.2, W * 0.5, W * 0.8];
  const list = signers.length ? signers : [{ name: "", designation: "আয়োজক, অগ্রদূত" }];
  list.forEach((sg, i) => {
    const x = xs[i] ?? cx;
    const img = imgs.signers && imgs.signers[i];
    if (img) drawContained(ctx, img, x, lineY - 4, 215, 62);
    const lg2 = ctx.createLinearGradient(x - 190, 0, x + 190, 0);
    lg2.addColorStop(0, "rgba(43,58,50,0)");
    lg2.addColorStop(0.15, "#2b3a32");
    lg2.addColorStop(0.85, "#2b3a32");
    lg2.addColorStop(1, "rgba(43,58,50,0)");
    ctx.fillStyle = lg2;
    ctx.fillRect(x - 190, lineY, 380, 2.5);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    if (sg.name) fitText(ctx, sg.name, x, lineY + 40, 400, 33, SERIF, 380, 20);
    ctx.fillStyle = "#4b5a52";
    fitText(ctx, sg.designation || "", x, lineY + (sg.name ? 76 : 40), 400, 25, SANS, 380, 16);
  });

  /* ৮) পাদটীকা */
  ctx.textAlign = "center";
  ctx.fillStyle = "#6b776f";
  setFont(ctx, 400, 18, SANS);
  ctx.fillStyle = "rgba(107,119,111,0.7)";
  const foot = [data.dateText ? data.dateText : "", data.serial ? `নং ${data.serial}` : ""].filter(Boolean).join("   ·   ");
  ctx.fillText(foot, cx, H - 106);
}
