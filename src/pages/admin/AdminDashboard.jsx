import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import RegistrationsTab from "./RegistrationsTab";
import QuestionsTab from "./QuestionsTab";
import QuizzesTab from "./QuizzesTab";
import MonitorTab from "./MonitorTab";
import ResultsTab from "./ResultsTab";
import EmailTab from "./EmailTab";
import CertificatesTab from "./CertificatesTab";
import SettingsTab from "./SettingsTab";

const TABS = [
  ["reg", "👥 রেজিস্ট্রেশন"],
  ["bank", "🗂 প্রশ্ন ব্যাংক"],
  ["quiz", "🎯 কুইজ"],
  ["monitor", "📡 লাইভ মনিটর"],
  ["result", "🏆 ফলাফল"],
  ["cert", "🏅 সনদপত্র"],
  ["email", "✉ ইমেইল"],
  ["settings", "⚙ নোটিশ ও সেটিংস"],
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const token = localStorage.getItem("bijoyq_admin_token");
  const [tab, setTab] = useState(() => sessionStorage.getItem("bq_admin_tab") || "reg");

  const logout = useCallback(() => {
    localStorage.removeItem("bijoyq_admin_token");
    navigate("/system-3212/admin-panel/login");
  }, [navigate]);

  // সব API কল এই একটা জায়গা দিয়ে — টোকেন বসানো, নেটওয়ার্ক ত্রুটি ও লগইন-মেয়াদ শেষ হওয়া সামলায়
  const call = useCallback(
    async (fn) => {
      try {
        const res = await fn(token);
        if (res?.code === "AUTH") {
          logout();
          return { ok: false, message: "সেশন শেষ — আবার লগইন করুন।" };
        }
        return res;
      } catch {
        return { ok: false, message: "সার্ভারের সাথে সংযোগ করা যায়নি।" };
      }
    },
    [token, logout]
  );

  if (!token) {
    navigate("/system-3212/admin-panel/login");
    return null;
  }

  const pick = (k) => {
    setTab(k);
    sessionStorage.setItem("bq_admin_tab", k);
  };

  return (
    <div className="min-h-screen bg-[var(--color-paper)]">
      <header className="sticky top-0 z-40 border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)] text-[var(--color-paper)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <img src="/images/agrodut-logo.png" alt="অগ্রদূত" className="h-9 w-9 rounded-full border-2 border-[var(--color-marigold)] bg-[var(--color-paper)] object-cover" />
            <span className="font-display text-base font-extrabold">বিজয় কুইজ-২০২৬ · অ্যাডমিন</span>
          </div>
          <button onClick={logout} className="rounded-full border-2 border-[var(--color-marigold)] px-3.5 py-1 font-display text-sm font-bold text-[var(--color-marigold)] hover:bg-[var(--color-marigold)] hover:text-[var(--color-ink-dark)]">
            লগআউট
          </button>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              onClick={() => pick(k)}
              className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 font-display text-sm font-bold transition ${tab === k ? "bg-[var(--color-marigold)] text-[var(--color-ink-dark)]" : "text-[var(--color-paper)]/85 hover:bg-white/10"}`}
            >
              {l}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {tab === "reg" && <RegistrationsTab call={call} />}
        {tab === "bank" && <QuestionsTab call={call} />}
        {tab === "quiz" && <QuizzesTab call={call} />}
        {tab === "monitor" && <MonitorTab call={call} />}
        {tab === "result" && <ResultsTab call={call} />}
        {tab === "cert" && <CertificatesTab call={call} />}
        {tab === "email" && <EmailTab call={call} />}
        {tab === "settings" && <SettingsTab call={call} />}
      </main>
    </div>
  );
}
