import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDuration } from "../../lib/format";
import { csvText, downloadCsv, printResultsPdf } from "../../lib/printPdf";
import { Badge, Btn, Msg } from "./ui";
import { AttemptDetail, QuizSelect, STATUS_LABEL } from "./MonitorTab";
import Loader from "../../components/Loader";

export default function ResultsTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    if (!quizId) return;
    setData(null);
    const res = await call((t) => api.adminQuizResults(t, quizId));
    if (res.ok) {
      setData(res.data);
      setError("");
    } else setError(res.message || "ফলাফল আনা যায়নি।");
  }, [call, quizId]);

  useEffect(() => {
    load();
  }, [load]);

  async function openDetail(r) {
    setDetail({ row: r, loading: true });
    const res = await call((t) => api.adminAttemptDetail(t, r.id));
    setDetail(res.ok ? { row: r, ...res.data } : { row: r, error: res.message });
  }

  function csv() {
    downloadCsv(`result-${data.quiz.title}.csv`, [
      ["র‍্যাঙ্ক", "নাম", "শ্রেণি", "প্রতিষ্ঠান", "মোবাইল", "সঠিক", "ভুল", "বাকি", "নম্বর", "সময় (মি:সে.মিলি)", "অবস্থা"],
      ...data.rows.map((r) => [r.rank || "", r.name, r.className, r.institution, csvText(r.phone), r.correct, r.wrong, r.unanswered, r.score, fmtDuration(r.timeMs), r.statusLabel]),
    ]);
  }

  const ranked = data?.rows.filter((r) => r.rank) || [];
  const top = ranked.slice(0, 3);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <QuizSelect call={call} value={quizId} onChange={setQuizId} />
        <Btn tone="ghost" onClick={load}>↻</Btn>
        {data && (
          <>
            <Btn tone="red" onClick={() => printResultsPdf({ quiz: data.quiz, rows: data.rows, logoUrl: location.origin + "/images/agrodut-logo.png" })}>⬇ PDF ডাউনলোড</Btn>
            <Btn tone="gold" onClick={csv}>⬇ CSV</Btn>
          </>
        )}
      </div>
      <p className="mt-1 text-xs text-[var(--color-text)]/60">‘PDF ডাউনলোড’ চাপলে প্রিন্ট উইন্ডো খুলবে — সেখানে গন্তব্য হিসেবে <b>Save as PDF</b> বেছে নিন। (এতে বাংলা অক্ষর নিখুঁত থাকে।)</p>
      <div className="mt-2"><Msg msg={error ? { type: "err", text: error } : null} /></div>
      {!data && quizId && !error && <Loader />}

      {data && (
        <>
          <p className="mt-3 text-sm text-[var(--color-text)]/75">
            র‍্যাঙ্কিং: <b>সর্বোচ্চ নম্বর</b>, নম্বর সমান হলে <b>সর্বনিম্ন সময়</b> (মিলিসেকেন্ডসহ)। র‍্যাঙ্কড {bn(ranked.length)} জন · মোট অংশগ্রহণ {bn(data.rows.length)} জন।
          </p>

          {top.length > 0 && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {top.map((r, i) => (
                <div key={r.id} className="rounded-2xl border-2 border-[var(--color-marigold)] bg-gradient-to-br from-white to-[var(--color-marigold)]/20 p-4 text-center shadow-[4px_4px_0_var(--color-ink)]">
                  <div className="text-4xl">{["🥇", "🥈", "🥉"][i]}</div>
                  <p className="bq-serif mt-1 text-lg font-black text-[var(--color-ink)]">{r.name}</p>
                  <p className="text-xs text-[var(--color-text)]/70">{r.className} · {r.institution}</p>
                  <p className="mt-2 font-display text-sm font-bold">নম্বর {bn(r.score)} · {fmtDuration(r.timeMs)}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 max-h-[65vh] overflow-auto rounded-xl border border-[var(--color-paper-line)] bg-white">
            <table className="bq-table w-full">
              <thead>
                <tr>{["র‍্যাঙ্ক", "নাম", "শ্রেণি", "প্রতিষ্ঠান", "মোবাইল", "সঠিক", "ভুল", "বাকি", "নম্বর", "সময়", "অবস্থা", ""].map((h, i) => <th key={i}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id} className={r.rank ? "" : "opacity-60"}>
                    <td className="font-extrabold">{r.rank ? bn(r.rank) : "—"}</td>
                    <td className="font-semibold">{r.name} {r.flags && <span title="সন্দেহজনক কার্যকলাপ">⚠</span>}</td>
                    <td>{r.className}</td>
                    <td className="max-w-[11rem] truncate" title={r.institution}>{r.institution}</td>
                    <td>{r.phone}</td>
                    <td className="text-[var(--color-greenpen)]">{bn(r.correct)}</td>
                    <td className="text-[var(--color-redpen)]">{bn(r.wrong)}</td>
                    <td>{bn(r.unanswered)}</td>
                    <td className="font-extrabold">{bn(r.score)}</td>
                    <td className="font-mono">{fmtDuration(r.timeMs)}</td>
                    <td><Badge tone={STATUS_LABEL[r.status]?.[1]}>{r.statusLabel}</Badge></td>
                    <td><Btn tone="ghost" onClick={() => openDetail(r)}>কে কোনটা ভুল/ঠিক</Btn></td>
                  </tr>
                ))}
                {data.rows.length === 0 && <tr><td colSpan={12} className="!py-8 text-center text-[var(--color-text)]/60">এখনো কেউ অংশ নেয়নি।</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {detail && <AttemptDetail detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
