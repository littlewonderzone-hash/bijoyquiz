import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime, fmtDuration, fmtTime, OPTION_LABELS } from "../../lib/format";
import { Badge, Btn, Modal, Msg } from "./ui";
import Loader from "../../components/Loader";

export const STATUS_LABEL = {
  in_progress: ["পরীক্ষা দিচ্ছে", "blue"],
  submitted: ["জমা দিয়েছে", "green"],
  auto_submitted: ["স্বয়ংক্রিয় জমা (নিয়ম ভঙ্গ)", "red"],
  timeout: ["সময় শেষে জমা", "gold"],
  cancelled: ["বাতিল", "red"],
};

const EVENT_LABEL = {
  tab: "ট্যাব/উইন্ডো পরিবর্তন",
  shot: "স্ক্রিনশট/প্রিন্টের চেষ্টা",
  fsexit: "ফুলস্ক্রিন থেকে বের",
  devtools: "ডেভেলপার টুল খোলা",
  copy: "কপি/পেস্টের চেষ্টা",
  rightclick: "রাইট-ক্লিক",
  keyblock: "নিষিদ্ধ কি-শর্টকাট",
  resume: "পরীক্ষায় পুনঃপ্রবেশ",
  takeover: "অন্য ডিভাইস থেকে পুনঃপ্রবেশ",
};

export function QuizSelect({ call, value, onChange }) {
  const [quizzes, setQuizzes] = useState(null);
  useEffect(() => {
    call((t) => api.adminListQuizzes(t)).then((res) => {
      if (res.ok) {
        const list = res.data.quizzes;
        setQuizzes(list);
        if (!value && list.length) {
          // সবচেয়ে সাম্প্রতিক শুরুর সময়ের কুইজটা আগে থেকে বাছাই
          const now = Date.now();
          const sorted = [...list].sort((a, b) => Math.abs(new Date(a.startAt) - now) - Math.abs(new Date(b.startAt) - now));
          onChange(sorted[0].id);
        }
      } else setQuizzes([]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call]);
  if (!quizzes) return <Loader />;
  if (!quizzes.length) return <p className="text-sm text-[var(--color-text)]/60">আগে একটি কুইজ তৈরি করুন।</p>;
  return (
    <select className="input !w-auto !py-1.5" value={value} onChange={(e) => onChange(e.target.value)}>
      {quizzes.map((q) => (
        <option key={q.id} value={q.id}>{q.title} — {fmtDateTime(q.startAt)}</option>
      ))}
    </select>
  );
}

export default function MonitorTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [detail, setDetail] = useState(null);
  const [cancelFor, setCancelFor] = useState(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState(null);
  const [auto, setAuto] = useState(true);
  const [showNot, setShowNot] = useState(false);
  const [tick, setTick] = useState(0);
  const inflight = useRef(false);

  const load = useCallback(async () => {
    if (!quizId || inflight.current) return;
    inflight.current = true;
    const res = await call((t) => api.adminMonitor(t, quizId));
    inflight.current = false;
    if (res.ok) {
      setData(res.data);
      setError("");
    } else setError(res.message || "মনিটর লোড হয়নি।");
  }, [call, quizId]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  useEffect(() => {
    if (!auto || !quizId) return;
    const id = setInterval(load, 5000); // প্রতি ৫ সেকেন্ডে আপডেট
    return () => clearInterval(id);
  }, [auto, quizId, load]);

  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);

  async function openDetail(r) {
    setDetail({ row: r, loading: true });
    const res = await call((t) => api.adminAttemptDetail(t, r.id));
    setDetail(res.ok ? { row: r, ...res.data } : { row: r, error: res.message });
  }

  async function doCancel() {
    const r = cancelFor;
    const res = await call((t) => api.adminCancelAttempt(t, r.id, reason));
    setCancelFor(null);
    setReason("");
    if (res.ok) {
      setMsg({ type: "ok", text: `${r.name}-এর পরীক্ষা বাতিল করা হয়েছে; তাকে জানানো হয়েছে।` });
      load();
    } else setMsg({ type: "err", text: res.message });
  }

  async function doReset(r) {
    const res = await call((t) => api.adminResetAttempt(t, r.id));
    if (res.ok) {
      setMsg({ type: "ok", text: `${r.name}-কে আবার পরীক্ষা দেওয়ার সুযোগ দেওয়া হয়েছে (পুরনো উত্তর মুছে গেছে)।` });
      load();
    } else setMsg({ type: "err", text: res.message });
  }

  const rows = (data?.rows || []).filter((r) => {
    if (filter === "all") return true;
    if (filter === "flag") return r.flags;
    return r.status === filter;
  });
  const serverSkew = data ? data.serverNow - Date.now() : 0;
  void tick;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <QuizSelect call={call} value={quizId} onChange={setQuizId} />
        <label className="flex items-center gap-1.5 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> স্বয়ংক্রিয় রিফ্রেশ (৫ সেকেন্ড)
        </label>
        <Btn tone="ghost" onClick={load}>↻ এখনই</Btn>
        {data && <span className="text-xs text-[var(--color-text)]/60">সর্বশেষ আপডেট: {fmtTime(data.serverNow)}</span>}
      </div>
      <div className="mt-2"><Msg msg={msg || (error ? { type: "err", text: error } : null)} /></div>

      {!data && quizId && !error && <Loader />}

      {data && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {[
              ["কনফার্মড", data.counts.confirmed, "var(--color-ink)"],
              ["শুরু করেছে", data.counts.started, "var(--color-bluepen)"],
              ["এখন দিচ্ছে", data.counts.inProgress, "var(--color-marigold-dark)"],
              ["জমা দিয়েছে", data.counts.submitted, "var(--color-greenpen)"],
              ["বাতিল", data.counts.cancelled, "var(--color-redpen)"],
              ["সন্দেহজনক", data.counts.suspicious, "var(--color-redpen)"],
              ["শুরু করেনি", data.counts.notStarted, "var(--color-text)"],
            ].map(([k, v, c]) => (
              <button
                key={k}
                onClick={() => (k === "শুরু করেনি" ? setShowNot(!showNot) : null)}
                className="rounded-xl border-2 bg-white p-2.5 text-center"
                style={{ borderColor: c }}
              >
                <p className="text-[0.7rem] font-semibold text-[var(--color-text)]/60">{k}</p>
                <p className="bq-serif text-2xl font-black" style={{ color: c }}>{bn(v)}</p>
              </button>
            ))}
          </div>

          {showNot && (
            <div className="mt-2 max-h-40 overflow-auto rounded-lg border border-[var(--color-paper-line)] bg-white p-3 text-sm">
              <p className="mb-1 font-bold">এখনো পরীক্ষা শুরু করেনি:</p>
              {data.notStarted.length === 0 ? "কেউ বাকি নেই 🎉" : data.notStarted.map((n, i) => <span key={i} className="mr-3 inline-block">{n.name} ({n.phone})</span>)}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[["all", "সব"], ["in_progress", "দিচ্ছে"], ["submitted", "জমা"], ["auto_submitted", "স্বয়ংক্রিয় জমা"], ["cancelled", "বাতিল"], ["flag", "⚠ সন্দেহজনক"]].map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={`rounded-full border-2 px-3 py-0.5 font-display text-xs font-bold ${filter === k ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white" : "border-[var(--color-ink)]/30 bg-white text-[var(--color-ink)]"}`}>
                {l}
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-[68vh] overflow-auto rounded-xl border border-[var(--color-paper-line)] bg-white">
            <table className="bq-table w-full">
              <thead>
                <tr>
                  {["", "নাম", "শ্রেণি", "অবস্থা", "উত্তর", "শুরু", "শেষ / সময়সীমা", "ট্যাব", "স্ক্রিনশট", "ফুলস্ক্রিন", "অন্যান্য", "কাজ"].map((h, i) => <th key={i}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const online = r.status === "in_progress" && Date.now() + serverSkew - r.lastSeen < Math.max(15000, (data.syncSeconds || 5) * 3000);
                  const [lbl, tone] = STATUS_LABEL[r.status] || [r.status, "gray"];
                  const endShown = r.submittedAt || r.endsAt;
                  return (
                    <tr key={r.id} className={r.flags ? "!bg-[var(--color-redpen)]/5" : ""}>
                      <td>{r.status === "in_progress" ? <span title={online ? "অনলাইন" : "সংযোগ নেই"} className={`inline-block h-2.5 w-2.5 rounded-full ${online ? "animate-pulse bg-[var(--color-greenpen)]" : "bg-[var(--color-redpen)]"}`} /> : null}</td>
                      <td className="font-semibold">{r.name} {r.flags && <span title="সন্দেহজনক কার্যকলাপ">⚠</span>}</td>
                      <td>{r.className}</td>
                      <td><Badge tone={tone}>{lbl}</Badge></td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <div className="h-2 w-16 overflow-hidden rounded-full bg-[var(--color-paper-line)]"><div className="h-full bg-[var(--color-ink)]" style={{ width: `${r.total ? (r.answered / r.total) * 100 : 0}%` }} /></div>
                          <b>{bn(r.answered)}/{bn(r.total)}</b>
                        </div>
                      </td>
                      <td>{fmtTime(r.startedAt)}</td>
                      <td>{endShown ? fmtTime(endShown) : "—"}{r.status === "in_progress" && <span className="text-[var(--color-text)]/50"> (সীমা)</span>}</td>
                      <td className={r.tab ? "font-bold text-[var(--color-redpen)]" : ""}>{bn(r.tab)}</td>
                      <td className={r.shot ? "font-bold text-[var(--color-redpen)]" : ""}>{bn(r.shot)}</td>
                      <td>{bn(r.fsexit)}</td>
                      <td className="text-xs">
                        {r.devtools ? `ডেভটুল ${bn(r.devtools)} ` : ""}
                        {r.copy ? `কপি ${bn(r.copy)} ` : ""}
                        {r.rightclick ? `রাইট-ক্লিক ${bn(r.rightclick)} ` : ""}
                        {r.resumes ? `পুনঃপ্রবেশ ${bn(r.resumes)}` : ""}
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <Btn tone="ghost" onClick={() => openDetail(r)}>বিস্তারিত</Btn>
                          {r.status === "in_progress" && <Btn tone="red" onClick={() => { setCancelFor(r); setReason(""); }}>বাতিল</Btn>}
                          {["cancelled", "auto_submitted"].includes(r.status) && <Btn tone="gold" onClick={() => doReset(r)}>রিসেট</Btn>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan={12} className="!py-8 text-center text-[var(--color-text)]/60">এই তালিকায় কেউ নেই।</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {cancelFor && (
        <Modal title={`${cancelFor.name}-এর পরীক্ষা বাতিল`} onClose={() => setCancelFor(null)}>
          <p className="text-sm">এখনই পরীক্ষা বন্ধ হয়ে যাবে এবং শিক্ষার্থীকে জানানো হবে যে পরীক্ষা বাতিল হয়েছে (ইমেইলেও)।</p>
          <textarea className="input mt-2" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="কারণ (অ্যাডমিন রেকর্ডের জন্য, ঐচ্ছিক)" />
          <div className="mt-3 flex justify-end gap-2">
            <Btn tone="ghost" onClick={() => setCancelFor(null)}>না</Btn>
            <Btn tone="red" onClick={doCancel}>পরীক্ষা বাতিল করুন</Btn>
          </div>
        </Modal>
      )}

      {detail && <AttemptDetail detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

export function AttemptDetail({ detail, onClose }) {
  const r = detail.row;
  return (
    <Modal title={`${r.name} — বিস্তারিত`} onClose={onClose} wide>
      {detail.loading && <Loader />}
      {detail.error && <Msg msg={{ type: "err", text: detail.error }} />}
      {detail.questions && (
        <>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <Badge tone="blue">{r.className} · {r.institution}</Badge>
            <Badge tone="gray">{r.phone}</Badge>
            {detail.summary && (
              <>
                <Badge tone="green">সঠিক {bn(detail.summary.correct)}</Badge>
                <Badge tone="red">ভুল {bn(detail.summary.wrong)}</Badge>
                <Badge tone="gray">বাকি {bn(detail.summary.unanswered)}</Badge>
                <Badge tone="gold">নম্বর {bn(detail.summary.score)}</Badge>
                {detail.summary.timeMs ? <Badge tone="blue">সময় {fmtDuration(detail.summary.timeMs)}</Badge> : null}
              </>
            )}
          </div>

          {detail.events?.length > 0 && (
            <div className="mt-3 rounded-lg border border-[var(--color-redpen)]/30 bg-[var(--color-redpen)]/5 p-3">
              <p className="font-display text-sm font-bold text-[var(--color-redpen)]">সন্দেহজনক ঘটনার তালিকা (সময়ক্রমে)</p>
              <ul className="mt-1 max-h-40 overflow-auto text-xs">
                {detail.events.map((e, i) => (
                  <li key={i}>{fmtTime(e.t)} — {EVENT_LABEL[e.type] || e.type}{e.detail ? ` (${e.detail})` : ""}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-3 font-display text-sm font-bold text-[var(--color-ink)]">প্রশ্ন ও উত্তর (শুধু অ্যাডমিন দেখতে পান)</p>
          <div className="mt-1 max-h-[45vh] space-y-2 overflow-auto pr-1">
            {detail.questions.map((q, i) => (
              <div key={i} className={`rounded-lg border-2 p-2.5 text-sm ${q.chosen === null ? "border-[var(--color-paper-line)] bg-white" : q.chosen === q.correct ? "border-[var(--color-greenpen)]/50 bg-[var(--color-greenpen)]/8" : "border-[var(--color-redpen)]/50 bg-[var(--color-redpen)]/8"}`}>
                <p className="font-semibold">{bn(i + 1)}. {q.text}</p>
                <p className="mt-1 text-xs">
                  {q.chosen === null ? <b>উত্তর দেয়নি</b> : <>দিয়েছে: <b>{OPTION_LABELS[q.chosen]}. {q.options[q.chosen]}</b></>}
                  {q.chosen !== q.correct && <> · সঠিক: <b className="text-[var(--color-greenpen)]">{OPTION_LABELS[q.correct]}. {q.options[q.correct]}</b></>}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
