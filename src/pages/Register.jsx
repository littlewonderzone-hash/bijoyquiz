import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { bn } from "../lib/format";
import Loader from "../components/Loader";

const DIVISIONS = ["ঢাকা", "চট্টগ্রাম", "রাজশাহী", "খুলনা", "বরিশাল", "সিলেট", "রংপুর", "ময়মনসিংহ"];

// প্রথম থেকে দ্বাদশ শ্রেণি
const CLASSES = ["প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ", "অন্যান্য"];

const empty = {
  name: "",
  className: "",
  institution: "",
  division: "",
  phone: "",
  email: "",
  password: "",
  password2: "",
  bkashSender: "",
  transactionId: "",
};

export default function Register() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [bkashCopied, setBkashCopied] = useState(false);
  const [settings, setSettings] = useState(null);
  const [hp, setHp] = useState(""); // হানিপট: মানুষ এটা দেখে না, বট ভরে ফেলে
  const openedAt = useRef(Date.now());
  const navigate = useNavigate();

  useEffect(() => {
    api.getSettings().then((r) => r.ok && setSettings(r.data)).catch(() => {});
  }, []);

  const fee = settings?.regFee || 16;
  const rawBkash = String(settings?.bkashNumber || "01872821870").replace(/[^0-9]/g, "");
  const bkashNumber = /^1[0-9]{9}$/.test(rawBkash) ? "0" + rawBkash : rawBkash; // শুরুর ০ হারালে ফিরিয়ে দেয়

  function copyBkashNumber() {
    navigator.clipboard
      .writeText(String(bkashNumber))
      .then(() => {
        setBkashCopied(true);
        setTimeout(() => setBkashCopied(false), 2000);
      })
      .catch(() => {});
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setPhoneLike = (key) => (e) => {
    const digitsOnly = e.target.value.replace(/[^0-9]/g, "").slice(0, 11);
    setForm((f) => ({ ...f, [key]: digitsOnly }));
  };

  function validateStep1() {
    if (!form.name || !form.className || !form.institution || !form.division || !form.phone || !form.email || !form.password || !form.password2) {
      return "সব ঘর পূরণ করুন।";
    }
    if (!/^01[0-9]{9}$/.test(form.phone)) {
      return "সঠিক মোবাইল নম্বর দিন (১১ ডিজিট, ০১ দিয়ে শুরু)।";
    }
    if (form.password.length < 4) {
      return "পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।";
    }
    if (form.password !== form.password2) {
      return "দুই ঘরের পাসওয়ার্ড মেলেনি — আবার দেখে লিখুন।";
    }
    return "";
  }

  function goNext() {
    const err = validateStep1();
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setStep(2);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.bkashSender || !form.transactionId) {
      setError("বিকাশ নম্বর ও ট্রানজেকশন আইডি দিন।");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const { password2, ...payload } = form; // eslint-disable-line no-unused-vars
      const res = await api.register({ ...payload, hp, t: Date.now() - openedAt.current });
      if (res.ok) {
        setDone(true);
      } else {
        setError(res.message || "নিবন্ধন ব্যর্থ হয়েছে, আবার চেষ্টা করুন।");
      }
    } catch {
      setError("সার্ভারের সাথে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-2xl border-2 border-[var(--color-greenpen)]/40 bg-[var(--color-greenpen)]/10 p-8">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--color-greenpen)] text-3xl text-white">✓</div>
          <h1 className="font-display mt-4 text-2xl font-bold text-[var(--color-greenpen)]">নিবন্ধন সম্পন্ন হয়েছে!</h1>
          <p className="mt-3 text-[var(--color-text)]/80">
            আপনার নিবন্ধন এখন <b>পেন্ডিং</b> অবস্থায় আছে। আপনার ইমেইলে একটি বার্তা পাঠানো হয়েছে (না পেলে স্প্যাম ফোল্ডার দেখুন)।
            ফি যাচাই হলে অ্যাডমিন নিবন্ধন কনফার্ম করবেন, তখন আরেকটি ইমেইল পাবেন।
          </p>
          <button
            onClick={() => navigate("/status")}
            className="mt-6 rounded-xl bg-[var(--color-ink)] px-6 py-3 font-display font-bold text-white"
          >
            স্ট্যাটাস দেখুন
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={hp}
        onChange={(e) => setHp(e.target.value)}
        style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
      />
      <h1 className="bq-serif text-3xl font-black text-[var(--color-ink)]">নিবন্ধন ফর্ম</h1>
      <p className="mt-1 text-sm text-[var(--color-text)]/70">
        ধাপ {bn(step)} / ২ — {step === 1 ? "শিক্ষার্থীর তথ্য" : "ফি পরিশোধ"}
      </p>

      <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-[var(--color-paper-line)]">
        <div className="h-full bg-gradient-to-r from-[var(--color-ink)] to-[var(--color-redpen)] transition-all" style={{ width: step === 1 ? "50%" : "100%" }} />
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-[var(--color-redpen)]/10 px-4 py-2 text-sm font-medium text-[var(--color-redpen)]">{error}</p>
      )}

      {step === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            goNext();
          }}
          className="mt-6 space-y-4"
        >
          <Field label="শিক্ষার্থীর নাম (বাংলায়)">
            <input className="input" required value={form.name} onChange={set("name")} placeholder="যেমনঃ রিয়ন খান" />
          </Field>
          <Field label="শ্রেণি">
            <select className="input" required value={form.className} onChange={set("className")}>
              <option value="">নির্বাচন করুন</option>
              {CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="প্রতিষ্ঠানের নাম">
            <input className="input" required value={form.institution} onChange={set("institution")} placeholder="যেমনঃ জামালপুর জিলা স্কুল" />
          </Field>
          <Field label="বিভাগ">
            <select className="input" required value={form.division} onChange={set("division")}>
              <option value="">নির্বাচন করুন</option>
              {DIVISIONS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="মোবাইল নম্বর">
            <input className="input" required value={form.phone} onChange={setPhoneLike("phone")} placeholder="01XXXXXXXXX" inputMode="numeric" maxLength={11} />
          </Field>
          <Field label="ইমেইল">
            <input className="input" required type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" />
          </Field>
          <Field label="পাসওয়ার্ড (পরবর্তীতে লগইনের জন্য)">
            <input className="input" required type="password" value={form.password} onChange={set("password")} autoComplete="new-password" />
          </Field>
          <Field label="পাসওয়ার্ড আবার লিখুন (নিশ্চিত করতে)">
            <input
              className={`input ${form.password2 && form.password !== form.password2 ? "!border-[var(--color-redpen)]" : ""}`}
              required
              type="password"
              value={form.password2}
              onChange={set("password2")}
              autoComplete="new-password"
            />
            {form.password2 && form.password !== form.password2 && <span className="mt-1 block text-xs font-semibold text-[var(--color-redpen)]">পাসওয়ার্ড মিলছে না</span>}
            {form.password2 && form.password === form.password2 && <span className="mt-1 block text-xs font-semibold text-[var(--color-greenpen)]">✓ মিলেছে</span>}
          </Field>

          <button type="submit" className="w-full rounded-xl bg-[var(--color-ink)] px-6 py-3 font-display text-base font-bold text-white transition hover:brightness-110">
            পরবর্তী ধাপ →
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="rounded-xl border-2 border-[var(--color-marigold)]/60 bg-[var(--color-marigold)]/10 p-4 text-sm leading-relaxed">
            <p className="font-display text-base font-extrabold text-[var(--color-ink)]">নিবন্ধন ফি: ৳{bn(fee)} টাকা</p>
            <p className="mt-1">
              নিচের বিকাশ নম্বরে{" "}
              <span className="inline-flex items-center gap-2 align-middle">
                <span className="font-display text-base font-bold text-[var(--color-ink)]">{bkashNumber}</span>
                <button
                  type="button"
                  onClick={copyBkashNumber}
                  title="নম্বর কপি করুন"
                  className="rounded-md border border-[var(--color-ink)]/30 bg-white px-2 py-0.5 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-white"
                >
                  {bkashCopied ? "কপি হয়েছে ✓" : "কপি করুন"}
                </button>
              </span>{" "}
              <b>৳{bn(fee)}</b> টাকা <b>Send Money</b> করুন, তারপর যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি ও ট্রানজেকশন আইডি নিচে লিখে জমা দিন।
              ফি যাচাইয়ের পর নিবন্ধন কনফার্ম করা হবে।
            </p>
          </div>

          <Field label="আপনার বিকাশ নম্বর (যেটি থেকে টাকা পাঠিয়েছেন)">
            <input className="input" required value={form.bkashSender} onChange={setPhoneLike("bkashSender")} placeholder="01XXXXXXXXX" inputMode="numeric" maxLength={11} />
          </Field>
          <Field label="ট্রানজেকশন আইডি (Transaction ID)">
            <input className="input" required value={form.transactionId} onChange={set("transactionId")} placeholder="যেমনঃ 9F7A2XYZ1" />
          </Field>

          <div className="flex gap-3">
            <button type="button" onClick={() => setStep(1)} className="rounded-xl border-2 border-[var(--color-ink)] px-5 py-3 font-display font-bold text-[var(--color-ink)]">
              ← পেছনে
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-xl bg-[var(--color-redpen)] px-6 py-3 font-display text-base font-bold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? "জমা হচ্ছে…" : "নিবন্ধন সম্পন্ন করুন"}
            </button>
          </div>
          {submitting && <Loader label="তথ্য জমা হচ্ছে…" />}
        </form>
      )}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">{label}</span>
      {children}
    </label>
  );
}
