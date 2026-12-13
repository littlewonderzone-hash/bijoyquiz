import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { bn, fmtDateTime } from "../lib/format";
import Loader from "../components/Loader";

export default function VerifyCertificate() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get("code") || "");
  const [res, setRes] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(e, c = code) {
    e?.preventDefault();
    setError("");
    setRes(null);
    setBusy(true);
    try {
      const r = await api.verifyCertificate(c.trim());
      if (r.ok) setRes(r.data);
      else setError(r.message || "যাচাই করা যায়নি।");
    } catch {
      setError("সার্ভারের সাথে সংযোগ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (params.get("code")) check(null, params.get("code"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <h1 className="bq-serif text-3xl font-black text-[var(--color-ink)]">সনদ যাচাই</h1>
      <p className="mt-1 text-sm text-[var(--color-text)]/70">সনদের নিচে ছাপা <b>সনদ নং</b> (যেমনঃ BQ26-3F9A12CD) লিখে সনদটি আসল কিনা মিলিয়ে নিন।</p>

      <form onSubmit={check} className="mt-5 flex gap-2">
        <input className="input uppercase" required placeholder="BQ26-XXXXXXXX" value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} />
        <button type="submit" disabled={busy || code.trim().length < 8} className="rounded-xl bg-[var(--color-ink)] px-5 font-display font-bold text-white disabled:opacity-60">যাচাই</button>
      </form>

      {busy && <Loader />}
      {error && <p className="mt-4 rounded-lg bg-[var(--color-redpen)]/10 px-4 py-2 text-sm font-medium text-[var(--color-redpen)]">{error}</p>}

      {res && res.valid === false && (
        <div className="mt-5 rounded-2xl border-2 border-[var(--color-redpen)] bg-[var(--color-redpen)]/5 p-5 text-center">
          <div className="text-4xl">✕</div>
          <p className="font-display mt-1 text-lg font-extrabold text-[var(--color-redpen)]">এই নম্বরে কোনো সনদ পাওয়া যায়নি</p>
          <p className="mt-1 text-sm text-[var(--color-text)]/70">নম্বরটি আবার দেখে লিখুন। ঠিক থাকলেও না মিললে সনদটি আসল নাও হতে পারে।</p>
        </div>
      )}

      {res && res.valid && (
        <div className="mt-5 overflow-hidden rounded-2xl border-2 border-[var(--color-greenpen)] bg-white shadow-[6px_6px_0_var(--color-marigold)]">
          <div className="bg-[var(--color-greenpen)] px-5 py-3 text-center text-white">
            <div className="text-3xl">✓</div>
            <p className="font-display text-lg font-extrabold">সনদটি আসল ও বৈধ</p>
          </div>
          <dl className="space-y-2 p-5 text-sm">
            {[
              ["নাম", res.name],
              ["শ্রেণি", `${res.className} শ্রেণি`],
              ["প্রতিষ্ঠান", res.institution],
              ["কুইজ", res.quizTitle],
              ["তারিখ", fmtDateTime(res.quizDate)],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 border-b border-[var(--color-paper-line)] pb-1.5">
                <dt className="w-24 shrink-0 font-semibold text-[var(--color-text)]/60">{k}</dt>
                <dd className="font-display font-bold text-[var(--color-ink)]">{v}</dd>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="rounded-full bg-[var(--color-greenpen)]/15 px-3 py-1 text-xs font-bold text-[var(--color-greenpen)]">🏅 অংশগ্রহণ সনদ ✓</span>
              {res.winnerRank > 0 && <span className="rounded-full bg-[var(--color-redpen)]/15 px-3 py-1 text-xs font-bold text-[var(--color-redpen)]">🏆 সম্মাননা সনদ — {bn(res.winnerRank)} স্থান ✓</span>}
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
