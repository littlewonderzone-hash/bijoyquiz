// কোনো লাইব্রেরি ছাড়া ছোট্ট PDF লেখক: প্রতিটি পাতায় একটা JPEG ছবি (A4 ল্যান্ডস্কেপ)।
// সনদ ক্যানভাসে ছবি করে আঁকা হয় (বাংলা যুক্তাক্ষর নিখুঁত থাকে), সেটাই PDF-এ বসে।

const A4_W = 841.89; // পয়েন্ট (১ পয়েন্ট = ১/৭২ ইঞ্চি)
const A4_H = 595.28;

const enc = new TextEncoder();
const u8 = (s) => enc.encode(s);

/** pages: [{ jpeg: Uint8Array, width: px, height: px }] → Blob (application/pdf) */
export function buildPdf(pages) {
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = (data) => {
    const b = typeof data === "string" ? u8(data) : data;
    parts.push(b);
    size += b.length;
  };
  const startObj = (n) => {
    offsets[n] = size;
    push(`${n} 0 obj\n`);
  };

  const n = pages.length;
  // অবজেক্ট নম্বর: ১ = Catalog, ২ = Pages, তারপর প্রতি পাতায় ৩টি (Page, Content, Image)
  const pageObj = (i) => 3 + i * 3;
  const contentObj = (i) => 4 + i * 3;
  const imageObj = (i) => 5 + i * 3;

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  startObj(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  startObj(2);
  push(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(" ")}] >>\nendobj\n`);

  pages.forEach((p, i) => {
    startObj(pageObj(i));
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 ${imageObj(i)} 0 R >> >> /Contents ${contentObj(i)} 0 R >>\nendobj\n`);

    const content = `q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`;
    startObj(contentObj(i));
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

    startObj(imageObj(i));
    push(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
    push(p.jpeg);
    push("\nendstream\nendobj\n");
  });

  const total = 3 + n * 3; // অবজেক্ট সংখ্যা (০ নম্বর সহ)
  const xrefAt = size;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) xref += `${String(offsets[k]).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  return new Blob(parts, { type: "application/pdf" });
}

/** ক্যানভাস → JPEG বাইট */
export async function canvasToJpeg(canvas, quality = 0.92) {
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
  if (!blob) throw new Error("ছবি তৈরি করা যায়নি");
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
