import { useEffect, useState } from "react";
import { certFileName, certificatePdf, certificatePreviewUrl } from "../lib/certRender";
import { downloadBlob } from "../lib/pdf";

/** সনদের প্রিভিউ + PDF ডাউনলোড (শিক্ষার্থী ও অ্যাডমিন — দুজনেই ব্যবহার করে) */
export default function CertPreview({ payload, item, onClose }) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    certificatePreviewUrl(payload, item)
      .then((u) => live && setUrl(u))
      .catch(() => live && setErr("প্রিভিউ তৈরি করা যায়নি।"));
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      live = false;
      document.removeEventListener("keydown", onKey);
    };
  }, [payload, item, onClose]);

  async function download() {
    setBusy(true);
    setErr("");
    try {
      const blob = await certificatePdf(payload, [item]);
      downloadBlob(blob, certFileName(payload.kind, item.name));
    } catch {
      setErr("PDF তৈরি করা যায়নি — আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center overflow-y-auto bg-black/75 px-3 py-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-4xl rounded-2xl border-4 border-[var(--color-marigold)] bg-[var(--color-paper)] p-3 shadow-2xl sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">{payload.kind === "winner" ? "🏆 সম্মাননা সনদ" : "🏅 অংশগ্রহণ সনদ"} — {item.name}</h3>
          <div className="flex gap-2">
            <button onClick={download} disabled={busy || !url} className="rounded-lg bg-[var(--color-redpen)] px-4 py-2 font-display text-sm font-bold text-white disabled:opacity-60">
              {busy ? "তৈরি হচ্ছে…" : "⬇ PDF ডাউনলোড"}
            </button>
            <button onClick={onClose} className="rounded-lg bg-[var(--color-ink)] px-3 py-2 font-bold text-white" aria-label="বন্ধ করুন">✕</button>
          </div>
        </div>
        {err && <p className="mb-2 rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm font-semibold text-[var(--color-redpen)]">{err}</p>}
        {url ? (
          <img src={url} alt="সনদের প্রিভিউ" className="w-full rounded-lg border border-[var(--color-paper-line)] shadow-lg" draggable={false} />
        ) : (
          !err && <div className="grid aspect-[1754/1240] place-items-center rounded-lg bg-white text-sm text-[var(--color-text)]/60">সনদ তৈরি হচ্ছে…</div>
        )}
      </div>
    </div>
  );
}
