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
  const [pubMail, setPubMail] = useState(true);
  const [pubBusy, setPubBusy] = useState(false);
  const [pubMsg, setPubMsg] = useState(null);
  const [mailNext, setMailNext] = useState(null);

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

  const mailText = (m) =>
    `${bn(m.sent)} জনকে ইমেইল গেছে।` + (m.failed ? ` ${bn(m.failed)}টি ঠিকানায় যায়নি।` : "") + (m.nextFrom !== null ? ` আজকের ইমেইল-সীমা শেষ — ${bn(m.total - m.nextFrom)} জন বাকি, ‘বাকিদের পাঠান’ চাপুন।` : " সবার কাছে সম্পন্ন ✓");

  async function publish(flag) {
    setPubBusy(true);
    setPubMsg(null);
    const res = await call((t) => api.adminPublishResult(t, { quizId, publish: flag, sendEmail: pubMail }));
    setPubBusy(false);
    if (res.ok) {
      const m = res.data.mail;
      setMailNext(m && m.nextFrom !== null ? m.nextFrom : null);
      setPubMsg({ type: "ok", text: flag ? "ফলাফল প্রকাশিত হয়েছে — এখন প্রত্যেক শিক্ষার্থী প্রোফাইলে শুধু নিজের নম্বর দেখছে।" + (m ? " " + mailText(m) : "") : "ফলাফল অপ্রকাশিত করা হয়েছে — শিক্ষার্থীরা আর নম্বর দেখতে পাবে না।" });
      load();
    } else setPubMsg({ type: "err", text: res.message });
  }

  async function sendMails(from) {
    setPubBusy(true);
    setPubMsg(null);
    const res = await call((t) => api.adminSendResultEmails(t, quizId, from));
    setPubBusy(false);
    if (res.ok) {
      setMailNext(res.data.nextFrom);
      setPubMsg({ type: res.data.nextFrom === null ? "ok" : "err", text: mailText(res.data) });
    } else setPubMsg({ type: "err", text: res.message });
  }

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
      {data && (
        <div className={`mt-3 rounded-xl border-2 p-3 ${data.quiz.resultPublished ? "border-[var(--color-greenpen)] bg-[var(--color-greenpen)]/8" : "border-[var(--color-marigold)] bg-[var(--color-marigold)]/10"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-[var(--color-ink)]">📢 শিক্ষার্থীদের ফলাফল প্রকাশ</span>
            <Badge tone={data.quiz.resultPublished ? "green" : "gold"}>{data.quiz.resultPublished ? "প্রকাশিত" : "অপ্রকাশিত"}</Badge>
            {data.quiz.resultMailedAt && <Badge tone="blue">ইমেইল গেছে ✓</Badge>}
          </div>
          <p className="mt-1 text-xs text-[var(--color-text)]/70">
            প্রকাশ করলে প্রত্যেক শিক্ষার্থী নিজের প্রোফাইলে <b>শুধু নিজের</b> প্রাপ্ত নম্বর (সঠিক/ভুল/বাকির সংখ্যাসহ) দেখবে — অন্য কারও নম্বর বা র‍্যাঙ্ক নয়। আপনি না চাইলে কিছুই দেখানো হবে না। সবার পরীক্ষা শেষ ও জমা হলে তবেই প্রকাশ করা যায়।
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!data.quiz.resultPublished && (
              <label className="flex items-center gap-1.5 text-sm font-semibold">
                <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={pubMail} onChange={(e) => setPubMail(e.target.checked)} /> প্রকাশের সাথে সবাইকে ইমেইলে নম্বর জানান
              </label>
            )}
            {data.quiz.resultPublished ? (
              <>
                <Btn tone="ghost" disabled={pubBusy} onClick={() => publish(false)}>অপ্রকাশ করুন</Btn>
                <Btn tone="gold" disabled={pubBusy} onClick={() => sendMails(0)}>✉ সবাইকে আবার ইমেইল</Btn>
              </>
            ) : (
              <Btn tone="red" disabled={pubBusy || !data.rows.length} onClick={() => publish(true)}>{pubBusy ? "প্রকাশ হচ্ছে…" : "📢 ফলাফল প্রকাশ করুন"}</Btn>
            )}
            {mailNext !== null && !pubBusy && <Btn tone="gold" onClick={() => sendMails(mailNext)}>⏭ বাকিদের পাঠান</Btn>}
          </div>
          <div className="mt-2"><Msg msg={pubMsg} /></div>
        </div>
      )}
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
