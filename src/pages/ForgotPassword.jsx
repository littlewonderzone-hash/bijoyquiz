import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { bn } from "../lib/format";
import Loader from "../components/Loader";

export default function ForgotPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [step, setStep] = useState(params.get("code") ? 2 : 1);
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState(params.get("code") || "");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function sendCode(e) {
    e?.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await api.requestPasswordReset(email.trim());
      if (res.ok) {
        setStep(2);
        setWait(60);
        setInfo("যদি এই ইমেইলে নিবন্ধন থাকে, তাহলে একটি ৬ ডিজিটের কোড পাঠানো হয়েছে (না পেলে স্প্যাম ফোল্ডার দেখুন)। কোডটি ১৫ মিনিট চালু থাকবে।");
      } else setError(res.message || "কোড পাঠানো যায়নি।");
    } catch {
      setError("সার্ভারের সাথে সংযোগ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  async function reset(e) {
    e.preventDefault();
    setError("");
    if (pw.length < 4) return setError("পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।");
    if (pw !== pw2) return setError("দুই ঘরের পাসওয়ার্ড মেলেনি।");
    setBusy(true);
    try {
      const res = await api.confirmPasswordReset(email.trim(), code.trim(), pw);
      if (res.ok) {
        localStorage.removeItem("bijoyq_student_token");
        setDone(true);
      } else setError(res.message || "পাসওয়ার্ড বদলানো যায়নি।");
    } catch {
      setError("সার্ভারের সাথে সংযোগ করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border-2 border-[var(--color-greenpen)]/40 bg-[var(--color-greenpen)]/10 p-8">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--color-greenpen)] text-3xl text-white">✓</div>
          <h1 className="font-display mt-4 text-2xl font-bold text-[var(--color-greenpen)]">পাসওয়ার্ড বদলানো হয়েছে</h1>
          <p className="mt-2 text-sm text-[var(--color-text)]/80">এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</p>
          <button onClick={() => navigate("/student/login")} className="mt-6 rounded-xl bg-[var(--color-ink)] px-6 py-3 font-display font-bold text-white">লগইন পেইজে যান</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-14">
      <div className="rounded-2xl border-2 border-[var(--color-ink)] bg-white p-6 shadow-[7px_7px_0_var(--color-redpen)]">
        <h1 className="bq-serif text-2xl font-black text-[var(--color-ink)]">পাসওয়ার্ড ভুলে গেছেন?</h1>
        <p className="mt-1 text-sm text-[var(--color-text)]/70">
          {step === 1 ? "নিবন্ধনের ইমেইল দিন — সেখানে একটি যাচাই-কোড পাঠানো হবে।" : "ইমেইলে আসা ৬ ডিজিটের কোড ও নতুন পাসওয়ার্ড দিন।"}
        </p>

        {error && <p className="mt-4 rounded-lg bg-[var(--color-redpen)]/10 px-4 py-2 text-sm font-medium text-[var(--color-redpen)]">{error}</p>}
        {info && !error && <p className="mt-4 rounded-lg bg-[var(--color-greenpen)]/10 px-4 py-2 text-sm font-medium text-[var(--color-greenpen)]">{info}</p>}

        {step === 1 && (
          <form onSubmit={sendCode} className="mt-5 space-y-4">
            <input className="input" required type="email" placeholder="ইমেইল" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-[var(--color-ink)] px-6 py-3 font-display font-bold text-white disabled:opacity-60">
              {busy ? "পাঠানো হচ্ছে…" : "কোড পাঠান"}
            </button>
            {busy && <Loader />}
          </form>
        )}

        {step === 2 && (
          <form onSubmit={reset} className="mt-5 space-y-3">
            <input className="input" required type="email" placeholder="ইমেইল" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input
              className="input text-center font-display text-2xl tracking-[0.5em]"
              required
              inputMode="numeric"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
              autoComplete="one-time-code"
            />
            <input className="input" required type="password" placeholder="নতুন পাসওয়ার্ড" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <input className="input" required type="password" placeholder="নতুন পাসওয়ার্ড আবার লিখুন" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
            {pw2 && pw !== pw2 && <p className="text-xs font-semibold text-[var(--color-redpen)]">পাসওয়ার্ড মিলছে না</p>}
            <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-xl bg-[var(--color-redpen)] px-6 py-3 font-display font-bold text-white disabled:opacity-60">
              {busy ? "বদলানো হচ্ছে…" : "পাসওয়ার্ড বদলান"}
            </button>
            {busy && <Loader />}
            <button
              type="button"
              disabled={wait > 0 || busy || !email}
              onClick={sendCode}
              className="w-full text-center text-sm font-semibold text-[var(--color-bluepen)] underline disabled:no-underline disabled:opacity-50"
            >
              {wait > 0 ? `নতুন কোড চাইতে ${bn(wait)} সেকেন্ড অপেক্ষা করুন` : "কোড পাননি? আবার পাঠান"}
            </button>
          </form>
        )}
      </div>
      <p className="mt-5 text-center text-sm text-[var(--color-text)]/60">
        <Link to="/student/login" className="font-semibold text-[var(--color-redpen)]">← লগইনে ফিরে যান</Link>
      </p>
    </div>
  );
}
