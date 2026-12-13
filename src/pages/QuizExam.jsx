import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { bn, fmtDateTime, fmtClock, OPTION_LABELS } from "../lib/format";
import { exitFs, fsSupported, installGuards, isFs, requestFs } from "../lib/guards";
import Countdown, { useCountdown } from "../components/Countdown";
import Loader from "../components/Loader";
import ZoomImage from "../components/ZoomImage";

const MAX_RETRY = 4;

export default function QuizExam() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem("bijoyq_student_token");

  // phase: loading | info | running | done | cancelled | blocked
  const [phase, setPhase] = useState("loading");
  const [info, setInfo] = useState(null);
  const [offset, setOffset] = useState(0);
  const [infoError, setInfoError] = useState("");
  const [agree, setAgree] = useState(false);
  const [starting, setStarting] = useState(false);

  // পরীক্ষা চলাকালীন অবস্থা
  const [exam, setExam] = useState(null);
  const [answers, setAnswers] = useState({});
  const [idx, setIdx] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [tabCount, setTabCount] = useState(0);
  const [warning, setWarning] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [focusLost, setFocusLost] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [needFs, setNeedFs] = useState(false);
  const [doneReason, setDoneReason] = useState("");
  const [blockMsg, setBlockMsg] = useState("");

  const answersRef = useRef({});
  const eventsRef = useRef([]);
  const idxRef = useRef(0);
  const tabRef = useRef(0);
  const examRef = useRef(null);
  const syncing = useRef(false);
  const finished = useRef(false);
  const submittingRef = useRef(false);
  const endsAtRef = useRef(0); // অ্যাডমিন সময় বাড়ালে সিঙ্কে নতুন সময় আসে
  const annRef = useRef(0);
  const [announce, setAnnounce] = useState([]);
  const seenAnn = useRef(new Set()); // একই ঘোষণা দুবার না দেখানোর জন্য

  // ---------- তথ্য লোড ----------
  const loadInfo = useCallback(async () => {
    try {
      const res = await api.quizInfo(token, quizId);
      if (res.ok) {
        setInfo(res.data);
        setOffset(res.data.serverNow - Date.now());
        setInfoError("");
        setPhase((p) => (p === "loading" ? "info" : p));
      } else if (res.code === "AUTH") {
        localStorage.removeItem("bijoyq_student_token");
        navigate("/student/login");
      } else {
        setInfoError(res.message || "কুইজের তথ্য আনা যায়নি।");
        setPhase((p) => (p === "loading" ? "info" : p));
      }
    } catch {
      setInfoError("সার্ভারের সাথে সংযোগ করা যায়নি।");
      setPhase((p) => (p === "loading" ? "info" : p));
    }
  }, [token, quizId, navigate]);

  useEffect(() => {
    if (!token) {
      navigate("/student/login");
      return;
    }
    loadInfo();
  }, [token, navigate, loadInfo]);

  // ---------- ইভেন্ট রেকর্ড ----------
  const pushEvent = useCallback((type, detail = "") => {
    eventsRef.current.push({ t: Date.now(), type, detail });
  }, []);

  // ---------- সিঙ্ক (প্রতি কয়েক সেকেন্ডে অ্যাডমিনের কাছে খবর) ----------
  const handleStatus = useCallback((res) => {
    if (!res) return;
    if (res.data && res.data.status === "in_progress") {
      if (res.data.endsAtMs) endsAtRef.current = res.data.endsAtMs;
      if (typeof res.data.annNow === "number") annRef.current = res.data.annNow;
      const fresh = (res.data.announcements || []).filter((x) => !seenAnn.current.has(x.id));
      fresh.forEach((x) => seenAnn.current.add(x.id));
      if (fresh.length) setAnnounce((a) => [...a, ...fresh]);
    }
    if (res.code === "SUPERSEDED") {
      finished.current = true;
      setBlockMsg("এই পরীক্ষা অন্য একটি ডিভাইস/ট্যাবে চালু হয়েছে, তাই এখানে বন্ধ করা হলো।");
      setPhase("blocked");
      exitFs();
      return;
    }
    if (res.data?.status === "cancelled") {
      finished.current = true;
      setPhase("cancelled");
      exitFs();
      return;
    }
    if (res.data && ["submitted", "auto_submitted", "timeout"].includes(res.data.status)) {
      finished.current = true;
      setDoneReason(res.data.status === "auto_submitted" ? "violation" : res.data.status === "timeout" ? "timeout" : "normal");
      setPhase("done");
      exitFs();
    }
  }, []);

  const syncNow = useCallback(async () => {
    const ex = examRef.current;
    if (!ex || syncing.current || finished.current || submittingRef.current) return;
    syncing.current = true;
    const evs = eventsRef.current.splice(0);
    try {
      const res = await api.syncQuiz({
        token,
        attemptId: ex.attemptId,
        deviceToken: ex.deviceToken,
        answers: answersRef.current,
        events: evs,
        currentIndex: idxRef.current,
        annSince: annRef.current,
      });
      if (res.ok) handleStatus(res);
      else {
        if (res.code === "SUPERSEDED") handleStatus(res);
        else eventsRef.current.unshift(...evs);
      }
    } catch {
      eventsRef.current.unshift(...evs);
    } finally {
      syncing.current = false;
    }
  }, [token, handleStatus]);

  // ---------- জমা ----------
  const submit = useCallback(
    async (reason) => {
      const ex = examRef.current;
      if (!ex || submittingRef.current || finished.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError("");
      setConfirmOpen(false);
      const evs = eventsRef.current.splice(0);
      let lastErr = "";
      for (let i = 0; i < MAX_RETRY; i++) {
        try {
          const res = await api.submitQuiz({
            token,
            attemptId: ex.attemptId,
            deviceToken: ex.deviceToken,
            answers: answersRef.current,
            events: evs,
            reason,
          });
          if (res.ok || res.data?.status) {
            finished.current = true;
            setDoneReason(reason === "violation" ? "violation" : reason === "timeout" ? "timeout" : "normal");
            setPhase(res.data?.status === "cancelled" ? "cancelled" : "done");
            setSubmitting(false);
            exitFs();
            return;
          }
          lastErr = res.message || "জমা দেওয়া যায়নি।";
          if (res.code === "SUPERSEDED") break;
        } catch {
          lastErr = "ইন্টারনেট সংযোগে সমস্যা।";
        }
        await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
      }
      // ব্যর্থ — ইভেন্টগুলো ফিরিয়ে রাখা, ব্যবহারকারী আবার চেষ্টা করতে পারবে
      eventsRef.current.unshift(...evs);
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitError(lastErr + " আপনার উত্তর ডিভাইসে আছে — ইন্টারনেট ঠিক করে আবার চেষ্টা করুন।");
    },
    [token]
  );

  // ---------- পরীক্ষা শুরু ----------
  async function begin() {
    setStarting(true);
    setInfoError("");
    const fsPromise = requestFs(); // অবশ্যই ক্লিকের সাথে সাথে ডাকতে হয়
    try {
      const res = await api.startQuiz(token, quizId);
      if (!res.ok) {
        setInfoError(res.message || "পরীক্ষা শুরু করা যায়নি।");
        setStarting(false);
        if (fsPromise) exitFs();
        loadInfo();
        return;
      }
      const d = res.data;
      examRef.current = d;
      endsAtRef.current = d.endsAtMs;
      annRef.current = d.annNow || 0;
      seenAnn.current = new Set((d.announcements || []).map((x) => x.id));
      setAnnounce(d.announcements || []);
      answersRef.current = d.answers || {};
      idxRef.current = d.currentIndex || 0;
      tabRef.current = d.tabSwitches || 0;
      eventsRef.current = [];
      finished.current = false;
      submittingRef.current = false;
      setOffset(d.serverNow - Date.now());
      setExam(d);
      setAnswers({ ...answersRef.current });
      setIdx(idxRef.current);
      setTabCount(tabRef.current);
      setNeedFs(fsSupported() && !isFs());
      setPhase("running");
    } catch {
      setInfoError("সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।");
      exitFs();
    } finally {
      setStarting(false);
    }
  }

  // ---------- চলাকালীন: পাহারা, টাইমার, সিঙ্ক ----------
  useEffect(() => {
    if (phase !== "running" || !exam) return;

    const maxTab = exam.maxTabSwitches || 3;

    const stopGuards = installGuards({
      onEvent: (type, detail) => {
        if (finished.current || submittingRef.current) return;
        pushEvent(type, detail);
        if (type === "tab") {
          tabRef.current += 1;
          setTabCount(tabRef.current);
          if (tabRef.current >= maxTab) {
            setWarning({ final: true, n: tabRef.current });
            submit("violation");
          } else {
            setWarning({ final: false, n: tabRef.current });
          }
        } else if (type === "shot") {
          setWarning({ shot: true });
        }
      },
      onFocus: (f) => setFocusLost(!f),
      onDevtools: (o) => setDevOpen(o),
    });

    const onFsChange = () => {
      if (!fsSupported()) return;
      if (!isFs()) {
        if (!finished.current && !submittingRef.current) {
          pushEvent("fsexit", "");
          setNeedFs(true);
        }
      } else setNeedFs(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    const syncMs = Math.max(2, exam.syncSeconds || 5) * 1000;
    const syncId = setInterval(syncNow, syncMs);

    const tickId = setInterval(() => {
      const left = endsAtRef.current - (Date.now() + offset);
      setRemaining(left);
      if (left <= 0 && !finished.current && !submittingRef.current) submit("timeout");
    }, 250);

    return () => {
      stopGuards();
      clearInterval(syncId);
      clearInterval(tickId);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [phase, exam, offset, pushEvent, submit, syncNow]);

  // পরীক্ষা শেষ হলে বডির ক্লাস/ফুলস্ক্রিন পরিষ্কার
  useEffect(() => {
    if (phase !== "running") document.body.classList.remove("bq-exam-active");
  }, [phase]);

  function choose(qid, displayedIdx) {
    if (answersRef.current[qid] !== undefined || submittingRef.current) return; // একবার বাছলে আর বদলানো যাবে না
    answersRef.current = { ...answersRef.current, [qid]: displayedIdx };
    setAnswers(answersRef.current);
  }

  function go(i) {
    idxRef.current = i;
    setIdx(i);
  }

  // =============== ভিউ ===============

  if (phase === "loading") return <Loader full label="লোড হচ্ছে…" />;

  if (phase === "done") {
    return (
      <EndScreen
        icon="✓"
        tone="green"
        title="আপনার উত্তর জমা হয়েছে"
        lines={[
          doneReason === "violation"
            ? "নিয়ম ভঙ্গের (বারবার ট্যাব পরিবর্তন) কারণে আপনার পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হয়ে গেছে।"
            : doneReason === "timeout"
              ? "সময় শেষ হওয়ায় আপনার উত্তর স্বয়ংক্রিয়ভাবে জমা হয়েছে।"
              : "আপনার অংশগ্রহণের জন্য ধন্যবাদ।",
          "ফলাফল ও সঠিক উত্তর শিক্ষার্থীদের দেখানো হবে না — আয়োজকরা পরীক্ষা শেষে ফলাফল ও বিজয়ীদের নাম ঘোষণা করবেন।",
        ]}
        onBack={() => navigate("/student")}
      />
    );
  }

  if (phase === "cancelled") {
    return (
      <EndScreen
        icon="✕"
        tone="red"
        title="আপনার পরীক্ষা বাতিল করা হয়েছে"
        lines={["সন্দেহজনক কার্যকলাপের কারণে আয়োজকরা আপনার এই পরীক্ষা বাতিল করেছেন।", "কোনো ভুল হয়ে থাকলে ‘যোগাযোগ’ পেইজ থেকে আয়োজকদের জানান।"]}
        onBack={() => navigate("/student")}
      />
    );
  }

  if (phase === "blocked") {
    return <EndScreen icon="!" tone="red" title="পরীক্ষা বন্ধ" lines={[blockMsg]} onBack={() => navigate("/student")} />;
  }

  if (phase === "info") {
    return (
      <InfoScreen
        info={info}
        error={infoError}
        offset={offset}
        agree={agree}
        setAgree={setAgree}
        starting={starting}
        onStart={begin}
        onBack={() => navigate("/student")}
      />
    );
  }

  // ---------- running ----------
  const qs = exam.questions;
  const q = qs[idx];
  const answeredCount = Object.keys(answers).length;
  const hideContent = focusLost || devOpen || needFs;
  const lowTime = remaining > 0 && remaining < 60000;
  const wm = `${exam.student?.name || ""} • ${exam.student?.phone || ""} • ${(exam.attemptId || "").slice(0, 6)}`;

  return (
    <div className="bq-noselect min-h-screen bg-[var(--color-paper)]">
      {/* ওয়াটারমার্ক */}
      <div className="bq-watermark" aria-hidden="true">
        {Array.from({ length: 48 }).map((_, i) => (
          <span key={i}>{wm}</span>
        ))}
      </div>

      {/* শীর্ষ বার */}
      <header className="sticky top-0 z-40 border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)] text-[var(--color-paper)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-extrabold">{exam.title}</p>
            <p className="text-xs text-[var(--color-marigold)]">
              উত্তর: {bn(answeredCount)}/{bn(qs.length)}
              {tabCount > 0 && <span className="ml-2 text-[#ffb4b4]">⚠ সতর্কতা {bn(tabCount)}/{bn(exam.maxTabSwitches)}</span>}
            </p>
          </div>
          <div className={`rounded-xl border-2 px-3 py-1 text-center font-display text-xl font-extrabold tabular-nums ${lowTime ? "animate-pulse border-[#ff8a8a] bg-[var(--color-redpen)] text-white" : "border-[var(--color-marigold)] text-[var(--color-marigold)]"}`}>
            ⏱ {fmtClock(remaining)}
          </div>
        </div>
      </header>

      <main className={`mx-auto max-w-3xl px-4 py-5 ${hideContent ? "bq-hidden-content" : ""}`}>
        {/* প্রশ্ন */}
        <section className="rounded-2xl border-2 border-[var(--color-ink)] bg-white p-5 shadow-[6px_6px_0_var(--color-marigold)]">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[var(--color-ink)] px-3 py-1 font-display text-xs font-bold text-white">
              প্রশ্ন {bn(idx + 1)} / {bn(qs.length)}
            </span>
            {answers[q.id] !== undefined && <span className="text-xs font-bold text-[var(--color-greenpen)]">✓ উত্তর দেওয়া হয়েছে</span>}
          </div>

          <p className="bq-q mt-4 whitespace-pre-wrap text-lg font-semibold text-[var(--color-ink-dark)]">{q.text}</p>
          {q.imageUrl && (
            <div className="mt-3">
              <ZoomImage src={q.imageUrl} alt="প্রশ্নের ছবি" eager className="max-h-80 w-auto max-w-full rounded-lg border border-[var(--color-paper-line)] object-contain" />
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            {q.options.map((opt, i) => {
              const chosen = answers[q.id] === i;
              const locked = answers[q.id] !== undefined;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={locked}
                  onClick={() => choose(q.id, i)}
                  className={`bq-opt ${chosen ? "bq-opt-chosen" : ""}`}
                >
                  <span className="bq-opt-label">{OPTION_LABELS[i]}</span>
                  <span className="bq-q whitespace-pre-wrap pt-0.5">{opt}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--color-text)]/60">
            {answers[q.id] !== undefined ? "এই প্রশ্নের উত্তর আর পরিবর্তন করা যাবে না।" : "সতর্কতা: একবার উত্তর বেছে নিলে আর বদলানো যাবে না।"}
          </p>
        </section>

        {/* নেভিগেশন */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <button onClick={() => go(Math.max(0, idx - 1))} disabled={idx === 0} className="rounded-xl border-2 border-[var(--color-ink)] px-5 py-2.5 font-display font-bold text-[var(--color-ink)] disabled:opacity-35">
            ← আগের
          </button>
          {idx < qs.length - 1 ? (
            <button onClick={() => go(idx + 1)} className="rounded-xl bg-[var(--color-ink)] px-6 py-2.5 font-display font-bold text-white">
              পরের →
            </button>
          ) : (
            <button onClick={() => setConfirmOpen(true)} className="rounded-xl bg-[var(--color-redpen)] px-6 py-2.5 font-display font-bold text-white">
              জমা দিন
            </button>
          )}
        </div>

        {/* প্রশ্ন-তালিকা */}
        <section className="mt-6 rounded-2xl border border-[var(--color-paper-line)] bg-white/80 p-4">
          <p className="mb-2 font-display text-sm font-bold text-[var(--color-ink)]">প্রশ্ন নেভিগেটর</p>
          <div className="flex flex-wrap gap-1.5">
            {qs.map((qq, i) => (
              <button
                key={qq.id}
                onClick={() => go(i)}
                className={`h-9 w-9 rounded-lg border-2 text-sm font-bold ${
                  i === idx
                    ? "border-[var(--color-redpen)] bg-[var(--color-redpen)] text-white"
                    : answers[qq.id] !== undefined
                      ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white"
                      : "border-[var(--color-paper-line)] bg-white text-[var(--color-ink)]"
                }`}
              >
                {bn(i + 1)}
              </button>
            ))}
          </div>
          <button onClick={() => setConfirmOpen(true)} className="mt-4 w-full rounded-xl bg-[var(--color-redpen)] py-3 font-display font-bold text-white">
            পরীক্ষা জমা দিন
          </button>
        </section>
      </main>

      {/* ---------- ওভারলে ---------- */}
      {needFs && !submitting && (
        <Overlay>
          <h3 className="bq-serif text-2xl font-black text-[var(--color-ink)]">ফুলস্ক্রিন মোডে ফিরুন</h3>
          <p className="mt-2 text-sm text-[var(--color-text)]/80">পরীক্ষা চলাকালীন ফুলস্ক্রিনে থাকা বাধ্যতামূলক। এখান থেকে বের হওয়ার ঘটনা অ্যাডমিন দেখতে পাচ্ছেন।</p>
          <button
            onClick={() => {
              requestFs();
            }}
            className="mt-5 w-full rounded-xl bg-[var(--color-ink)] py-3 font-display font-bold text-white"
          >
            ফুলস্ক্রিনে ফিরে যান
          </button>
        </Overlay>
      )}

      {warning && !warning.final && !warning.shot && (
        <Overlay tone="red">
          <h3 className="bq-serif text-2xl font-black text-[var(--color-redpen)]">⚠ সতর্কতা {bn(warning.n)}/{bn(exam.maxTabSwitches)}</h3>
          <p className="mt-2 text-sm">
            আপনি পরীক্ষার ট্যাব/উইন্ডো থেকে সরে গিয়েছিলেন। এটা নিয়ম বিরুদ্ধ এবং অ্যাডমিন প্যানেলে রেকর্ড হয়েছে।
            আর {bn(exam.maxTabSwitches - warning.n)} বার এরকম করলে আপনার পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হয়ে যাবে।
          </p>
          <button onClick={() => setWarning(null)} className="mt-5 w-full rounded-xl bg-[var(--color-redpen)] py-3 font-display font-bold text-white">
            বুঝেছি, পরীক্ষায় ফিরছি
          </button>
        </Overlay>
      )}

      {warning?.shot && (
        <Overlay tone="red">
          <h3 className="bq-serif text-2xl font-black text-[var(--color-redpen)]">⚠ স্ক্রিনশট/প্রিন্টের চেষ্টা শনাক্ত</h3>
          <p className="mt-2 text-sm">প্রশ্নের স্ক্রিনশট নেওয়া বা প্রিন্ট করা নিষিদ্ধ। ঘটনাটি আপনার অ্যাকাউন্টে রেকর্ড হয়েছে এবং অ্যাডমিন দেখতে পাচ্ছেন। আপনার নামসহ ওয়াটারমার্ক স্ক্রিনে আছে।</p>
          <button onClick={() => setWarning(null)} className="mt-5 w-full rounded-xl bg-[var(--color-redpen)] py-3 font-display font-bold text-white">
            বুঝেছি
          </button>
        </Overlay>
      )}

      {warning?.final && (
        <Overlay tone="red">
          <h3 className="bq-serif text-2xl font-black text-[var(--color-redpen)]">পরীক্ষা জমা হচ্ছে…</h3>
          <p className="mt-2 text-sm">{bn(exam.maxTabSwitches)} বার ট্যাব পরিবর্তনের কারণে আপনার পরীক্ষা স্বয়ংক্রিয়ভাবে জমা দেওয়া হচ্ছে।</p>
        </Overlay>
      )}

      {announce.length > 0 && !submitting && (
        <Overlay>
          <h3 className="bq-serif text-xl font-black text-[var(--color-ink)]">📢 আয়োজকদের ঘোষণা</h3>
          <ul className="mt-3 space-y-2">
            {announce.map((a, i) => (
              <li key={a.id || i} className="rounded-lg bg-[var(--color-marigold)]/20 px-3 py-2 text-sm font-semibold">{a.message}</li>
            ))}
          </ul>
          <button onClick={() => setAnnounce([])} className="mt-5 w-full rounded-xl bg-[var(--color-ink)] py-3 font-display font-bold text-white">বুঝেছি</button>
        </Overlay>
      )}

      {confirmOpen && (
        <Overlay>
          <h3 className="bq-serif text-2xl font-black text-[var(--color-ink)]">পরীক্ষা জমা দেবেন?</h3>
          <p className="mt-2 text-sm">
            আপনি {bn(qs.length)}টির মধ্যে <b>{bn(answeredCount)}</b>টির উত্তর দিয়েছেন
            {qs.length - answeredCount > 0 && <>, <b className="text-[var(--color-redpen)]">{bn(qs.length - answeredCount)}</b>টি বাকি</>}। জমা দেওয়ার পর আর ফেরা যাবে না।
          </p>
          <div className="mt-5 flex gap-3">
            <button onClick={() => setConfirmOpen(false)} className="flex-1 rounded-xl border-2 border-[var(--color-ink)] py-3 font-display font-bold text-[var(--color-ink)]">
              না, ফিরে যাই
            </button>
            <button onClick={() => submit("manual")} className="flex-1 rounded-xl bg-[var(--color-redpen)] py-3 font-display font-bold text-white">
              হ্যাঁ, জমা দিন
            </button>
          </div>
        </Overlay>
      )}

      {submitting && (
        <Overlay>
          <Loader label="উত্তর জমা হচ্ছে… অপেক্ষা করুন" />
        </Overlay>
      )}

      {submitError && !submitting && (
        <Overlay tone="red">
          <h3 className="bq-serif text-xl font-black text-[var(--color-redpen)]">জমা দেওয়া যায়নি</h3>
          <p className="mt-2 text-sm">{submitError}</p>
          <button onClick={() => submit("manual")} className="mt-5 w-full rounded-xl bg-[var(--color-redpen)] py-3 font-display font-bold text-white">
            আবার চেষ্টা করুন
          </button>
        </Overlay>
      )}
    </div>
  );
}

function Overlay({ children, tone }) {
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 px-4 backdrop-blur-sm">
      <div className={`w-full max-w-md rounded-2xl border-4 bg-[var(--color-paper)] p-6 shadow-2xl ${tone === "red" ? "border-[var(--color-redpen)]" : "border-[var(--color-marigold)]"}`}>{children}</div>
    </div>
  );
}

function EndScreen({ icon, tone, title, lines, onBack }) {
  const color = tone === "green" ? "var(--color-greenpen)" : "var(--color-redpen)";
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--color-paper)] px-4">
      <div className="w-full max-w-md rounded-2xl border-4 bg-white p-8 text-center shadow-[8px_8px_0_var(--color-marigold)]" style={{ borderColor: color }}>
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full text-3xl font-bold text-white" style={{ background: color }}>{icon}</div>
        <h1 className="bq-serif mt-4 text-2xl font-black" style={{ color }}>{title}</h1>
        {lines.map((l, i) => (
          <p key={i} className="mt-3 text-sm leading-relaxed text-[var(--color-text)]/80">{l}</p>
        ))}
        <button onClick={onBack} className="mt-6 w-full rounded-xl bg-[var(--color-ink)] py-3 font-display font-bold text-white">
          পোর্টালে ফিরে যান
        </button>
      </div>
    </div>
  );
}

/** পরীক্ষার আগে ডিভাইস-পরীক্ষা: ইন্টারনেট, ফুলস্ক্রিন, ঘড়ি */
function SystemCheck({ offset }) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const skew = Math.round(Math.abs(offset) / 1000);
  const items = [
    [online, "ইন্টারনেট সংযোগ আছে", "ইন্টারনেট নেই — সংযোগ ঠিক করুন"],
    [fsSupported(), "ফুলস্ক্রিন সমর্থিত", "এই ব্রাউজারে ফুলস্ক্রিন জোর করে চালানো যায় না (iPhone-এ সাধারণ) — পরীক্ষা তবুও দেওয়া যাবে, ট্যাব বদলালে সতর্কতা কাজ করবে। সম্ভব হলে কম্পিউটার/Android ব্যবহার করুন"],
    [skew < 10, "ডিভাইসের ঘড়ি ঠিক আছে", `ডিভাইসের ঘড়ি প্রায় ${bn(skew)} সেকেন্ড ভুল — সমস্যা নেই, পরীক্ষার সময় সার্ভারের ঘড়িতে গোনা হয়; তবে কাউন্টডাউন সার্ভারের সময়ে চলবে`],
  ];
  return (
    <section className="mt-6 rounded-2xl border-2 border-[var(--color-paper-line)] bg-white p-4">
      <h2 className="font-display text-sm font-bold text-[var(--color-ink)]">আপনার ডিভাইস প্রস্তুত তো?</h2>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map(([ok, good, bad], i) => (
          <li key={i} className={`flex gap-2 ${ok ? "text-[var(--color-greenpen)]" : "text-[var(--color-marigold-dark)]"}`}>
            <span className="font-bold">{ok ? "✓" : "⚠"}</span>
            <span>{ok ? good : bad}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InfoScreen({ info, error, offset, agree, setAgree, starting, onStart, onBack }) {
  const startMs = info ? new Date(info.quiz.startAt).getTime() : 0;
  const closeMs = info ? startMs + (info.quiz.entryWindowMin || 0) * 60000 : 0;
  const toStart = useCountdown(startMs, offset);
  const toClose = useCountdown(closeMs, offset);
  const notStarted = toStart && !toStart.expired;
  const closed = toClose?.expired && info?.myState !== "in_progress";

  if (!info) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="rounded-lg bg-[var(--color-redpen)]/10 px-4 py-3 text-sm font-medium text-[var(--color-redpen)]">{error || "কুইজ পাওয়া যায়নি।"}</p>
        <Link to="/student" className="mt-5 inline-block font-display font-bold text-[var(--color-ink)] underline">← পোর্টালে ফিরুন</Link>
      </div>
    );
  }

  const q = info.quiz;
  const resume = info.myState === "in_progress";
  const blockedReason = !info.canParticipate
    ? info.blockMessage || "আপনি এই কুইজে অংশ নিতে পারবেন না।"
    : info.myState === "done"
      ? "আপনি ইতিমধ্যে এই কুইজে অংশ নিয়েছেন।"
      : info.myState === "cancelled"
        ? "আপনার পরীক্ষা বাতিল করা হয়েছে।"
        : "";
  const canClick = !blockedReason && !notStarted && !closed && (agree || resume);

  return (
    <div className="min-h-screen bg-[var(--color-paper)]">
      <header className="border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)] text-[var(--color-paper)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <span className="font-display text-lg font-extrabold">বিজয় কুইজ-২০২৬</span>
          <button onClick={onBack} className="text-sm font-semibold text-[var(--color-marigold)] underline">← পোর্টাল</button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="bq-serif text-3xl font-black text-[var(--color-ink)]">{q.title}</h1>
        <p className="mt-1 text-sm text-[var(--color-text)]/70">শুরু: {fmtDateTime(q.startAt)}</p>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["প্রশ্ন", `${bn(q.questionCount)}টি`],
            ["সময়", `${bn(q.durationMin)} মিনিট`],
            ["প্রতি প্রশ্নে", `${bn(q.marksPerQuestion)} নম্বর`],
            ["নেগেটিভ মার্কিং", q.negative ? `${bn(q.negativePct)}% কাটা` : "নেই"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border-2 border-[var(--color-ink)] bg-white p-3 text-center shadow-[3px_3px_0_var(--color-marigold)]">
              <p className="text-[0.7rem] font-semibold text-[var(--color-text)]/55">{k}</p>
              <p className="font-display text-base font-extrabold text-[var(--color-ink)]">{v}</p>
            </div>
          ))}
        </div>

        {notStarted && (
          <div className="mt-6 rounded-2xl bg-[var(--color-ink)] p-5 text-center text-[var(--color-paper)]">
            <p className="font-display text-sm font-bold text-[var(--color-marigold)]">কুইজ শুরু হতে বাকি</p>
            <Countdown targetMs={startMs} offset={offset} className="mt-3 justify-center" />
            <p className="mt-3 text-xs opacity-80">নিচের নিয়মগুলো মনোযোগ দিয়ে পড়ে নিন। কাউন্টডাউন শেষ হলে ‘পরীক্ষা শুরু করুন’ চালু হবে।</p>
          </div>
        )}

        <SystemCheck offset={offset} />

        <section className="mt-6 rounded-2xl border-2 border-[var(--color-ink)] bg-white p-5">
          <h2 className="bq-serif text-xl font-black text-[var(--color-redpen)]">পরীক্ষার নিয়মাবলি</h2>
          <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text)]">{q.rules || "কোনো বিশেষ নিয়ম দেওয়া হয়নি।"}</div>
          <div className="mt-4 rounded-lg bg-[var(--color-redpen)]/8 p-3 text-xs leading-relaxed text-[var(--color-redpen)]">
            <b>নিরাপত্তা নোটিশ:</b> পরীক্ষা ফুলস্ক্রিনে চলবে · {bn(q.maxTabSwitches)} বার ট্যাব/উইন্ডো পরিবর্তন করলে পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হবে · কপি-পেস্ট, রাইট-ক্লিক,
            স্ক্রিনশট ও প্রিন্ট নিষিদ্ধ · একবার উত্তর বাছলে আর বদলানো যাবে না · সন্দেহজনক কার্যকলাপে অ্যাডমিন যেকোনো সময় পরীক্ষা বাতিল করতে পারেন।
          </div>
        </section>

        {error && <p className="mt-4 rounded-lg bg-[var(--color-redpen)]/10 px-4 py-2 text-sm font-medium text-[var(--color-redpen)]">{error}</p>}
        {blockedReason && <p className="mt-4 rounded-lg bg-[var(--color-marigold)]/20 px-4 py-3 text-sm font-semibold text-[var(--color-marigold-dark)]">{blockedReason}</p>}
        {closed && !blockedReason && <p className="mt-4 rounded-lg bg-[var(--color-redpen)]/10 px-4 py-3 text-sm font-semibold text-[var(--color-redpen)]">এই কুইজে প্রবেশের সময়সীমা শেষ হয়ে গেছে।</p>}

        {!blockedReason && !closed && !resume && (
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border-2 border-[var(--color-paper-line)] bg-white p-3">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-ink)]" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span className="text-sm font-semibold">আমি উপরের নিয়মগুলো সম্পূর্ণ পড়েছি এবং সেগুলো মেনে চলতে রাজি আছি।</span>
          </label>
        )}

        {!blockedReason && !closed && (
          <button
            onClick={onStart}
            disabled={!canClick || starting}
            className="mt-5 w-full rounded-xl bg-[var(--color-redpen)] py-4 font-display text-lg font-extrabold text-white shadow-md transition enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:bg-[var(--color-text)]/30 disabled:shadow-none"
          >
            {starting ? "শুরু হচ্ছে…" : resume ? "পরীক্ষায় ফিরে যান" : "পরীক্ষা শুরু করুন"}
          </button>
        )}
        {starting && <Loader label="প্রশ্ন লোড হচ্ছে…" />}
      </main>
    </div>
  );
}
