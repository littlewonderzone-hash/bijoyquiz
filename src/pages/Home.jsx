import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { bn, fmtDateTime } from "../lib/format";
import Countdown from "../components/Countdown";
import MemorialArt from "../components/MemorialArt";

const RIBBON = [
  "৫৫তম মহান বিজয় দিবস — ১৬ ডিসেম্বর",
  "৩০ লক্ষ শহীদের স্মরণে",
  "বিজয় কুইজ-২০২৬",
  "প্রথম থেকে দ্বাদশ শ্রেণির জন্য",
  "সর্বোচ্চ নম্বর, সর্বনিম্ন সময় — বিজয়ী সেই",
  "অগ্রদূত-এর আয়োজনে",
];

const FEATURES = [
  { glyph: "⚡", title: "লাইভ কুইজ", text: "সারা বাংলাদেশ একসাথে পরীক্ষা দেয়।", accent: "var(--color-redpen)", bg: "১" },
  { glyph: "🔀", title: "নতুন প্রশ্নের সমাহার", text: "প্রচলিত ধারার বাইরে নতুন চিন্তার উন্মেষ", accent: "var(--color-ink)", bg: "২" },
  { glyph: "⏱", title: "ফলাফল ঘোষণা", text: "সর্বনিম্ন সময়ে সর্বোচ্চ স্কোরধারী হবে বিজয়ী।", accent: "var(--color-marigold-dark)", bg: "৩" },
  { glyph: "🛡", title: "নকলমুক্ত পরীক্ষা ব্যবস্থা", text: "সার্বক্ষণিক নজরদারি নিশ্চিত করা হবে", accent: "var(--color-greenpen)", bg: "৪" },
];

const STEPS = [
  { t: "নিবন্ধন করুন", d: "নাম, শ্রেণি, প্রতিষ্ঠান ও যোগাযোগের তথ্য দিন।" },
  { t: "ফি পাঠান", d: "বিকাশে নিবন্ধন ফি পাঠিয়ে ট্রানজেকশন আইডি দিন।" },
  { t: "কনফার্মেশন", d: "যাচাই শেষে ইমেইলে কনফার্মেশন পাবেন।" },
  { t: "লাইভ কুইজ দিন", d: "লগইন করে নির্ধারিত সময়ে কুইজে অংশ নিন।" },
];

const FACTS = [
  { year: "১৯৭১", title: "নয় মাসের মুক্তিযুদ্ধ", text: "২৫ মার্চের কালরাত্রি থেকে শুরু হয়ে নয় মাসের রক্তক্ষয়ী মুক্তিযুদ্ধের পর বাংলাদেশ স্বাধীন হয়।" },
  { year: "১৬ ডিসেম্বর", title: "বিজয়ের দিন", text: "১৯৭১ সালের ১৬ ডিসেম্বর ঢাকার রেসকোর্স ময়দানে (বর্তমান সোহরাওয়ার্দী উদ্যান) পাকিস্তানি বাহিনী আত্মসমর্পণ করে।" },
  { year: "স্মৃতিসৌধ", title: "জাতীয় স্মৃতিসৌধ", text: "সাভারে অবস্থিত জাতীয় স্মৃতিসৌধ মুক্তিযুদ্ধের শহীদদের স্মরণে নির্মিত — প্রতি ১৬ ডিসেম্বর সেখানে শ্রদ্ধা জানাতে মানুষ ভিড় করে।" },
];

export default function Home() {
  const [settings, setSettings] = useState(null);
  const [offset, setOffset] = useState(0);
  const [openFact, setOpenFact] = useState(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        if (res.ok) {
          setSettings(res.data);
          if (res.data.serverNow) setOffset(res.data.serverNow - Date.now());
        }
      })
      .catch(() => {});
  }, []);

  const fee = settings?.regFee || 16;
  const quiz = settings?.nextQuiz;
  const quizMs = quiz ? new Date(quiz.startAt).getTime() : 0;

  return (
    <div>
      {settings?.maintenanceMode && (
        <div className="bg-[var(--color-redpen)] px-4 py-2 text-center text-sm font-semibold text-white">
          সাইটটি বর্তমানে রক্ষণাবেক্ষণের কাজ চলছে — কিছুক্ষণ পর আবার চেষ্টা করুন।
        </div>
      )}

      {/* ---------- হিরো ---------- */}
      <section className="bq-hero">
        <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 pb-32 pt-12 md:grid-cols-[1.15fr_1fr] md:pb-36 md:pt-16">
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-marigold)]/60 bg-black/20 px-3 py-1 text-xs font-semibold text-[var(--color-marigold)]">
              <svg viewBox="0 0 40 26" className="bq-flag h-4 w-6" aria-hidden="true">
                <rect width="40" height="26" fill="#006a4e" />
                <circle cx="18" cy="13" r="7.5" fill="#f42a41" />
              </svg>
              বিজয় দিবস ২০২৬ উপলক্ষে
            </span>
            <h1 className="bq-serif mt-4 text-5xl font-black leading-[1.1] sm:text-6xl">
              বিজয় <span className="text-[var(--color-marigold)]">কুইজ</span>-২০২৬
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[var(--color-paper)]/85">
              মহান বিজয় দিবসের গৌরবে অগ্রদূত আয়োজিত অনলাইন লাইভ কুইজ। প্রথম থেকে দ্বাদশ শ্রেণির সকল শিক্ষার্থী অংশ নিতে পারবে —
              নিবন্ধন ফি মাত্র <b className="text-[var(--color-marigold)]">৳{bn(fee)}</b>।
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="rounded-xl bg-[var(--color-marigold)] px-7 py-3 font-display text-base font-extrabold text-[var(--color-ink-dark)] shadow-lg transition hover:-translate-y-0.5 hover:brightness-110"
              >
                এখনই নিবন্ধন করুন →
              </Link>
              <Link
                to="/student/login"
                className="rounded-xl border-2 border-[var(--color-paper)]/70 px-7 py-3 font-display text-base font-bold text-[var(--color-paper)] transition hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)]"
              >
                লগইন
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap gap-2 text-xs font-semibold">
              {["প্রথম – দ্বাদশ শ্রেণি", `ফি ৳${bn(fee)}`, "শুধু MCQ", "লাইভ ও র‍্যান্ডম"].map((c) => (
                <span key={c} className="rounded-full border border-[var(--color-paper)]/30 bg-white/10 px-3 py-1">
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* বিজয়ের সূর্য */}
          <div className="bq-sun-wrap relative z-10">
            <div className="relative">
              <div className="bq-sun-ray" />
              <div className="bq-sun text-center">
                <div className="px-6">
                  <p className="font-display text-sm font-bold tracking-wide text-[var(--color-marigold)]">মহান</p>
                  <p className="bq-serif text-4xl font-black leading-tight sm:text-5xl">বিজয় দিবস</p>
                  <p className="bq-serif mt-1 text-6xl font-black leading-none text-[var(--color-marigold)] sm:text-7xl">১৬</p>
                  <p className="font-display text-xl font-bold">ডিসেম্বর ১৯৭১</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <MemorialArt className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full md:h-40" />
      </section>

      {/* ---------- ফিতা ---------- */}
      <div className="bq-marquee" aria-hidden="true">
        <div className="bq-marquee-track">
          {[...RIBBON, ...RIBBON, ...RIBBON, ...RIBBON].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>

      {/* ---------- পরবর্তী কুইজ ---------- */}
      {quiz && (
        <section className="bq-paper border-b border-[var(--color-paper-line)]">
          <div className="mx-auto max-w-5xl px-4 py-10 text-center">
            <p className="font-display text-sm font-bold text-[var(--color-redpen)]">পরবর্তী লাইভ কুইজ</p>
            <h2 className="bq-serif mt-1 text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">{quiz.title}</h2>
            <p className="mt-1 text-sm text-[var(--color-text)]/75">
              {fmtDateTime(quiz.startAt)} · সময় {bn(quiz.durationMin)} মিনিট · {bn(quiz.questionCount)}টি প্রশ্ন
            </p>
            <Countdown targetMs={quizMs} offset={offset} className="mt-5 justify-center" />
          </div>
        </section>
      )}

      {/* ---------- ফিচার ---------- */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="bq-serif text-center text-3xl font-black text-[var(--color-ink)]">কেন বিজয় কুইজ?</h2>
        <p className="mx-auto mt-2 max-w-lg text-center text-sm text-[var(--color-text)]/70">
          বিজয়ের মাসে জ্ঞানের প্রতিযোগিতা — সুষ্ঠু, দ্রুত ও স্বচ্ছ।
        </p>
        <div className="mt-9 grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="bq-feature" style={{ "--accent": f.accent }}>
              <div className="bq-glyph">{f.glyph}</div>
              <h3 className="font-display mt-3 text-xl font-extrabold text-[var(--color-ink)]">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-text)]/80">{f.text}</p>
              <span className="bq-feature-bg">{f.bg}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="bq-divider" />

      {/* ---------- ধাপ ---------- */}
      <section className="bq-paper">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="bq-serif text-center text-3xl font-black text-[var(--color-ink)]">অংশ নেবেন যেভাবে</h2>
          <div className="bq-steps mt-10">
            {STEPS.map((s, i) => (
              <div key={s.t} className="bq-step">
                <div className="bq-step-num">{bn(i + 1)}</div>
                <h3 className="font-display text-lg font-extrabold text-[var(--color-ink)]">{s.t}</h3>
                <p className="mt-1 text-sm text-[var(--color-text)]/75">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- বিজয়ী কে হবে ---------- */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <div className="grid items-center gap-6 rounded-3xl border-2 border-[var(--color-ink)] bg-white p-6 shadow-[8px_8px_0_var(--color-marigold)] sm:grid-cols-[auto_1fr] sm:p-8">
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[var(--color-redpen)] text-5xl shadow-[0_0_0_6px_var(--color-marigold)]">🏆</div>
          <div>
            <h2 className="bq-serif text-2xl font-black text-[var(--color-ink)]">কে হবে বিজয়ী?</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text)]/85">
              যে শিক্ষার্থী <b>সর্বোচ্চ নম্বর</b> পাবে সে-ই বিজয়ী। একাধিক জনের নম্বর সমান হলে যে <b>সবচেয়ে কম সময়ে</b> কুইজ শেষ করেছে
              তাকে পুরস্কৃত করা হবে — আর এই সময় গোনা হবে <b>মিলিসেকেন্ড</b> পর্যন্ত। কুইজ শেষে ফলাফল প্রকাশ করবেন শুধু আয়োজকরা।
            </p>
          </div>
        </div>
      </section>

      {/* ---------- ইতিহাসের পাতা ---------- */}
      <section className="bg-[var(--color-ink)] py-14 text-[var(--color-paper)]">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="bq-serif text-center text-3xl font-black">ইতিহাসের পাতা থেকে</h2>
          <p className="mt-2 text-center text-sm text-[var(--color-paper)]/70">কার্ডে ট্যাপ করে পড়ুন</p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {FACTS.map((f, i) => (
              <button key={f.year} type="button" className="bq-fact" onClick={() => setOpenFact(openFact === i ? null : i)}>
                <div className="bq-fact-year">{f.year}</div>
                <h3 className="font-display mt-2 text-lg font-extrabold">{f.title}</h3>
                <p className={`mt-1 text-sm leading-relaxed text-[var(--color-paper)]/85 ${openFact === i ? "" : "line-clamp-2"}`}>{f.text}</p>
                <span className="mt-2 block text-xs font-bold text-[var(--color-marigold)]">{openFact === i ? "কম দেখুন ▲" : "আরও পড়ুন ▼"}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- শেষ আহ্বান ---------- */}
      <section className="mx-auto max-w-3xl px-4 py-14 text-center">
        <h2 className="bq-serif text-3xl font-black text-[var(--color-ink)]">বিজয়ের উৎসবে শামিল হোন</h2>
        <p className="mt-2 text-sm text-[var(--color-text)]/75">মাত্র ৳{bn(fee)} টাকায় নিবন্ধন করে অংশ নিন বিজয় কুইজ-২০২৬-এ।</p>
        <Link
          to="/register"
          className="mt-6 inline-block rounded-xl bg-[var(--color-redpen)] px-8 py-3 font-display text-base font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110"
        >
          নিবন্ধন শুরু করুন →
        </Link>
      </section>
    </div>
  );
}
