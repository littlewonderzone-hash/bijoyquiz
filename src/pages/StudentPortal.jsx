import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { bn, fmtDateTime } from "../lib/format";
import Countdown, { useCountdown } from "../components/Countdown";
import Loader from "../components/Loader";
import FloatingContact from "../components/FloatingContact";

const STATUS = {
  pending: { text: "পেন্ডিং", cls: "bg-[var(--color-marigold)]/25 text-[var(--color-marigold-dark)]" },
  confirmed: { text: "কনফার্মড", cls: "bg-[var(--color-greenpen)]/15 text-[var(--color-greenpen)]" },
  rejected: { text: "রিজেক্টেড", cls: "bg-[var(--color-redpen)]/15 text-[var(--color-redpen)]" },
};

export default function StudentPortal() {
  const navigate = useNavigate();
  const token = localStorage.getItem("bijoyq_student_token");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);

  const logout = useCallback(() => {
    localStorage.removeItem("bijoyq_student_token");
    navigate("/student/login");
  }, [navigate]);

  const load = useCallback(async () => {
    try {
      const res = await api.studentMe(token);
      if (res.ok) {
        setData(res.data);
        setOffset(res.data.serverNow - Date.now());
        setError("");
      } else if (res.code === "AUTH") {
        logout();
      } else {
        setError(res.message || "তথ্য আনা যায়নি।");
      }
    } catch {
      setError("সার্ভারের সাথে সংযোগ করা যায়নি।");
    }
  }, [token, logout]);

  useEffect(() => {
    if (!token) {
      navigate("/student/login");
      return;
    }
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [token, navigate, load]);

  if (!token) return null;

  return (
    <div className="min-h-screen bg-[var(--color-paper)]">
      <header className="border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)] text-[var(--color-paper)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/images/agrodut-logo.png" alt="অগ্রদূত" className="h-10 w-10 rounded-full border-2 border-[var(--color-marigold)] bg-[var(--color-paper)] object-cover" />
            <span className="font-display text-lg font-extrabold">বিজয় কুইজ-২০২৬</span>
          </Link>
          <button onClick={logout} className="rounded-full border-2 border-[var(--color-marigold)] px-4 py-1 font-display text-sm font-bold text-[var(--color-marigold)] hover:bg-[var(--color-marigold)] hover:text-[var(--color-ink-dark)]">
            লগআউট
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        {!data && !error && <Loader label="লোড হচ্ছে…" />}
        {error && !data && <p className="rounded-lg bg-[var(--color-redpen)]/10 px-4 py-3 text-sm font-medium text-[var(--color-redpen)]">{error}</p>}

        {data && (
          <>
            {/* প্রোফাইল */}
            <section className="rounded-2xl border-2 border-[var(--color-ink)] bg-white p-5 shadow-[6px_6px_0_var(--color-marigold)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text)]/60">স্বাগতম</p>
                  <h1 className="bq-serif text-2xl font-black text-[var(--color-ink)]">{data.profile.name}</h1>
                  <p className="text-sm text-[var(--color-text)]/70">
                    {data.profile.className} শ্রেণি · {data.profile.institution}
                  </p>
                </div>
                <span className={`rounded-full px-4 py-1 font-display text-sm font-bold ${STATUS[data.profile.status]?.cls}`}>
                  নিবন্ধন: {STATUS[data.profile.status]?.text || data.profile.status}
                </span>
              </div>
              {data.profile.status === "pending" && (
                <p className="mt-3 rounded-lg bg-[var(--color-marigold)]/15 px-3 py-2 text-sm text-[var(--color-marigold-dark)]">
                  আপনার নিবন্ধন যাচাই চলছে। অ্যাডমিন কনফার্ম করলে তবেই আপনি কুইজে অংশ নিতে পারবেন।
                </p>
              )}
              {data.profile.status === "rejected" && (
                <p className="mt-3 rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm text-[var(--color-redpen)]">
                  আপনার নিবন্ধন গ্রহণ করা হয়নি{data.profile.note ? ` — কারণ: ${data.profile.note}` : ""}। বিস্তারিত জানতে <Link to="/contact" className="underline">যোগাযোগ</Link> করুন।
                </p>
              )}
            </section>

            {/* নোটিশ */}
            {data.notices?.length > 0 && (
              <section className="mt-5 space-y-2">
                {data.notices.map((n) => (
                  <div key={n.id} className="flex gap-3 rounded-xl border border-[var(--color-marigold)] bg-[var(--color-marigold)]/15 px-4 py-3 text-sm">
                    <span>📢</span>
                    <p className="flex-1">{n.message}</p>
                  </div>
                ))}
              </section>
            )}

            {/* লাইভ কুইজ */}
            <h2 className="bq-serif mt-9 text-xl font-black text-[var(--color-ink)]">লাইভ কুইজ</h2>
            <div className="mt-3 space-y-5">
              {data.quizzes.length === 0 && (
                <div className="rounded-2xl border-2 border-dashed border-[var(--color-paper-line)] bg-white/60 p-8 text-center text-[var(--color-text)]/70">
                  <div className="text-4xl">⏳</div>
                  <p className="mt-2 font-display font-bold">এখনো কোনো লাইভ কুইজ নির্ধারিত হয়নি</p>
                  <p className="mt-1 text-sm">কুইজের তারিখ ঠিক হলে ইমেইলে জানানো হবে এবং এখানেও দেখা যাবে।</p>
                </div>
              )}
              {data.quizzes.map((q) => (
                <QuizCard key={q.id} quiz={q} offset={offset} confirmed={data.profile.status === "confirmed"} onGo={() => navigate(`/quiz/${q.id}`)} />
              ))}
            </div>
          </>
        )}
      </main>

      <FloatingContact studentName={data?.profile?.name} />
    </div>
  );
}

function QuizCard({ quiz, offset, confirmed, onGo }) {
  const startMs = new Date(quiz.startAt).getTime();
  const closeMs = startMs + (quiz.entryWindowMin || 0) * 60000;
  const toStart = useCountdown(startMs, offset);
  const toClose = useCountdown(closeMs, offset);

  const notStarted = toStart && !toStart.expired;
  const closed = toClose?.expired && quiz.myState !== "in_progress";
  const finished = quiz.myState === "done";
  const cancelled = quiz.myState === "cancelled";

  let label = "লাইভ কুইজ দিন";
  let disabled = false;
  let hint = "";

  if (!confirmed) {
    disabled = true;
    hint = "নিবন্ধন কনফার্ম না হওয়া পর্যন্ত কুইজে অংশ নেওয়া যাবে না।";
  } else if (finished) {
    disabled = true;
    label = "অংশগ্রহণ সম্পন্ন ✓";
    hint = "আপনার উত্তর জমা হয়েছে। ফলাফল আয়োজকরা প্রকাশ করবেন।";
  } else if (cancelled) {
    disabled = true;
    label = "পরীক্ষা বাতিল";
    hint = "আয়োজকদের সিদ্ধান্তে আপনার পরীক্ষা বাতিল করা হয়েছে।";
  } else if (notStarted) {
    disabled = true;
    hint = "কাউন্টডাউন শেষ হলে বাটনটি চালু হবে।";
  } else if (closed) {
    disabled = true;
    label = "প্রবেশের সময় শেষ";
  } else if (quiz.myState === "in_progress") {
    label = "পরীক্ষায় ফিরে যান";
  }

  return (
    <article className="overflow-hidden rounded-2xl border-2 border-[var(--color-ink)] bg-white shadow-[6px_6px_0_var(--color-redpen)]">
      <div className="bg-[var(--color-ink)] px-5 py-3 text-[var(--color-paper)]">
        <p className="text-xs font-semibold text-[var(--color-marigold)]">{notStarted ? "শীঘ্রই শুরু" : closed || finished ? "লাইভ কুইজ" : "● এখন লাইভ"}</p>
        <h3 className="bq-serif text-xl font-black">{quiz.title}</h3>
      </div>
      <div className="p-5">
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Info k="শুরু" v={fmtDateTime(quiz.startAt)} wide />
          <Info k="সময়" v={`${bn(quiz.durationMin)} মিনিট`} />
          <Info k="প্রশ্ন" v={`${bn(quiz.questionCount)}টি`} />
        </div>

        {notStarted && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-semibold text-[var(--color-text)]/60">শুরু হতে বাকি</p>
            <Countdown targetMs={startMs} offset={offset} />
          </div>
        )}

        <button
          onClick={onGo}
          disabled={disabled}
          className="mt-5 w-full rounded-xl bg-[var(--color-redpen)] px-6 py-3.5 font-display text-lg font-extrabold text-white shadow-md transition enabled:hover:-translate-y-0.5 enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:bg-[var(--color-text)]/30 disabled:shadow-none"
        >
          {label}
        </button>
        {hint && <p className="mt-2 text-center text-xs text-[var(--color-text)]/65">{hint}</p>}
      </div>
    </article>
  );
}

function Info({ k, v, wide }) {
  return (
    <div className={`rounded-lg bg-[var(--color-paper)] px-3 py-2 ${wide ? "col-span-2" : ""}`}>
      <p className="text-[0.7rem] font-semibold text-[var(--color-text)]/55">{k}</p>
      <p className="font-display font-bold text-[var(--color-ink)]">{v}</p>
    </div>
  );
}
