// বাংলা সংখ্যা, তারিখ-সময় ও সময়কাল ফরম্যাট করার ছোট ছোট সহায়ক ফাংশন।

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
export const bn = (v) => String(v ?? "").replace(/[0-9]/g, (d) => BN_DIGITS[+d]);

export const DHAKA_OFFSET_MS = 6 * 3600 * 1000; // বাংলাদেশ = UTC+৬

/** ISO সময় → "১৬ ডিসেম্বর ২০২৬, সকাল ১০:০০" (ঢাকার সময়) */
export function fmtDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleString("bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function fmtTime(ms) {
  if (!ms) return "—";
  return new Date(ms).toLocaleTimeString("bn-BD", {
    timeZone: "Asia/Dhaka",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

/** মিলিসেকেন্ড → "০২:১৪.৩৪২" (মিনিট:সেকেন্ড.মিলিসেকেন্ড) */
export function fmtDuration(ms) {
  if (ms === null || ms === undefined || ms === "" || isNaN(ms)) return "—";
  ms = Math.max(0, Math.round(+ms));
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return bn(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(3, "0")}`);
}

/** মিলিসেকেন্ড → "০৩:২৫" (কাউন্টডাউনের জন্য, ঘণ্টা থাকলে "১:০৩:২৫") */
export function fmtClock(ms) {
  ms = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(ms / 3600);
  const m = Math.floor((ms % 3600) / 60);
  const s = ms % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return bn(h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`);
}

/** "datetime-local" ইনপুটের মান (ঢাকার সময়) → ISO (+০৬:০০) */
export function localInputToIso(v) {
  if (!v) return "";
  return `${v}:00+06:00`;
}

/** ISO → "datetime-local" ইনপুটের মান (ঢাকার সময়ে) */
export function isoToLocalInput(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  return new Date(t + DHAKA_OFFSET_MS).toISOString().slice(0, 16);
}

export const OPTION_LABELS = ["ক", "খ", "গ", "ঘ", "ঙ", "চ"];
