// ফলাফল PDF: নতুন উইন্ডোতে সুন্দর করে সাজানো পেইজ খুলে প্রিন্ট ডায়ালগ দেয় — সেখানে "Save as PDF" বেছে নিলেই PDF নামে।
// (বাংলা যুক্তাক্ষর ঠিক রাখতে ব্রাউজারের নিজস্ব রেন্ডারিং ব্যবহার করা হয়েছে — তাই ফন্ট ভাঙে না।)
import { bn, fmtDateTime, fmtDuration } from "./format";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function printResultsPdf({ quiz, rows, logoUrl }) {
  const w = window.open("", "_blank");
  if (!w) {
    alert("পপ-আপ ব্লক করা আছে — ব্রাউজারে পপ-আপের অনুমতি দিয়ে আবার চেষ্টা করুন।");
    return;
  }
  const ranked = rows.filter((r) => r.rank);
  const body = rows
    .map((r) => {
      const medal = r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : "";
      return `<tr class="${r.rank ? "" : "muted"}">
        <td>${r.rank ? bn(r.rank) + " " + medal : "—"}</td>
        <td>${esc(r.name)}</td>
        <td>${esc(r.className)}</td>
        <td>${esc(r.institution)}</td>
        <td>${esc(r.phone)}</td>
        <td class="c">${bn(r.correct)}</td>
        <td class="c">${bn(r.wrong)}</td>
        <td class="c">${bn(r.unanswered)}</td>
        <td class="c"><b>${bn(r.score)}</b></td>
        <td class="c">${fmtDuration(r.timeMs)}</td>
        <td>${esc(r.statusLabel)}${r.flags ? " ⚠" : ""}</td>
      </tr>`;
    })
    .join("");

  w.document.write(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${esc(quiz.title)} — ফলাফল</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;600;700&family=Noto+Serif+Bengali:wght@700;900&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: "Noto Sans Bengali", sans-serif; color: #1b2a22; font-size: 11px; margin: 0; }
    .head { display: flex; align-items: center; gap: 12px; border-bottom: 4px solid #c8102e; padding-bottom: 8px; }
    .head img { width: 54px; height: 54px; border-radius: 50%; border: 2px solid #e9a820; object-fit: cover; }
    h1 { font-family: "Noto Serif Bengali", serif; font-size: 22px; margin: 0; color: #064b36; }
    .sub { color: #555; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #064b36; color: #fff; padding: 5px 6px; text-align: left; font-size: 10.5px; }
    td { padding: 4px 6px; border-bottom: 1px solid #ddd; vertical-align: top; }
    tr:nth-child(even) td { background: #f5f1e6; }
    tr.muted td { color: #888; }
    .c { text-align: center; }
    .foot { margin-top: 10px; color: #666; font-size: 10px; }
  </style></head><body>
  <div class="head">
    <img src="${esc(logoUrl)}" alt="">
    <div>
      <h1>${esc(quiz.title)} — চূড়ান্ত ফলাফল</h1>
      <div class="sub">বিজয় কুইজ-২০২৬ · অগ্রদূত · কুইজের তারিখ: ${esc(fmtDateTime(quiz.startAt))} · প্রশ্ন ${bn(quiz.questionCount)}টি · প্রতি প্রশ্নে ${bn(quiz.marksPerQuestion)} নম্বর · নেগেটিভ মার্কিং: ${quiz.negative ? bn(quiz.negativePct) + "%" : "নেই"}</div>
      <div class="sub">র‍্যাঙ্কিং: সর্বোচ্চ নম্বর, নম্বর সমান হলে সর্বনিম্ন সময় (মিলিসেকেন্ডসহ) · মোট র‍্যাঙ্কড: ${bn(ranked.length)} জন</div>
    </div>
  </div>
  <table>
    <thead><tr><th>র‍্যাঙ্ক</th><th>নাম</th><th>শ্রেণি</th><th>প্রতিষ্ঠান</th><th>মোবাইল</th><th>সঠিক</th><th>ভুল</th><th>বাকি</th><th>নম্বর</th><th>সময় (মি:সে.মিলি)</th><th>অবস্থা</th></tr></thead>
    <tbody>${body}</tbody>
  </table>
  <div class="foot">তৈরির সময়: ${esc(fmtDateTime(new Date().toISOString()))} · ⚠ = সন্দেহজনক কার্যকলাপ রেকর্ড আছে</div>
  </body></html>`);
  w.document.close();
  printWhenReady(w);
}

/** নতুন উইন্ডোর ফন্ট লোড হলে প্রিন্ট ডায়ালগ খোলে (পেজে ইনলাইন স্ক্রিপ্ট রাখা হয় না — নিরাপত্তা-হেডারের (CSP) কারণে) */
function printWhenReady(w) {
  const go = () => {
    try {
      w.focus();
      w.print();
    } catch (e) {
      /* ignore */
    }
  };
  setTimeout(() => {
    const fr = w.document.fonts && w.document.fonts.ready;
    if (fr) fr.then(() => setTimeout(go, 200)).catch(go);
    else go();
  }, 1200);
}

/** Excel-এ খুললেও নম্বরের শুরুর ০ না হারানোর জন্য ="017…" আকারে লেখা */
export const csvText = (v) => (v ? `="${String(v).replace(/"/g, "")}"` : "");

// ব্যবহারকারীর লেখা "=…", "+…", "-…", "@…" দিয়ে শুরু হলে Excel সেটাকে সূত্র হিসেবে চালাতে পারে (CSV injection) — তাই আগে ' বসিয়ে নিরাপদ করা হয়
const csvSafe = (c) => (typeof c === "string" && /^[=+\-@\t\r]/.test(c) ? "'" + c : c);

export function downloadCsv(filename, rows) {
  const csv = rows
    .map((r) => r.map((c) => (typeof c === "string" && c.startsWith('="') ? c : `"${String(csvSafe(c) ?? "").replace(/"/g, '""')}"`)).join(","))
    .join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
