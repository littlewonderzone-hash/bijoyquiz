import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { Btn, Confirm, Field, Msg } from "./ui";

const BASE_AUDIENCES = [
  ["all", "সব নিবন্ধিত (পেন্ডিং, কনফার্মড, রিজেক্টেড — সবাই)"],
  ["confirmed", "শুধু কনফার্মড"],
  ["pending", "শুধু পেন্ডিং"],
  ["rejected", "শুধু রিজেক্টেড"],
];

// ইমেইলের লেখাকে প্রিভিউর জন্য HTML করা (সার্ভারের মতোই: লিংক ক্লিকযোগ্য, [লেখা](লিংক) সমর্থিত)
function preview(text) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g, (m, label, u1, u2) => {
      if (u1) return `<a style="color:#c8102e;font-weight:bold">${label}</a>`;
      return `<a style="color:#c8102e;font-weight:bold">${u2}</a>`;
    })
    .replace(/\n/g, "<br>");
}

export default function EmailTab({ call }) {
  const [quizzes, setQuizzes] = useState([]);
  const [quota, setQuota] = useState(null);
  const [audience, setAudience] = useState("confirmed");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [testTo, setTestTo] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function loadQuota() {
    const o = await call((t) => api.adminOverview(t));
    if (o.ok) setQuota(o.data.mailQuota);
  }

  useEffect(() => {
    call((t) => api.adminListQuizzes(t)).then((r) => r.ok && setQuizzes(r.data.quizzes));
    loadQuota();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const audiences = [
    ...BASE_AUDIENCES,
    ...quizzes.flatMap((q) => [
      [`participants:${q.id}`, `‘${q.title}’-এ অংশ নিয়েছে যারা`],
      [`notstarted:${q.id}`, `‘${q.title}’ (${fmtDateTime(q.startAt)}) — কনফার্মড কিন্তু এখনো অংশ নেয়নি`],
    ]),
  ];

  async function send(test) {
    setBusy(true);
    setMsg(null);
    setConfirm(false);
    const res = await call((t) => api.adminSendBulkEmail(t, { audience, subject, message, testTo: test ? testTo.trim() : "" }));
    setBusy(false);
    if (res.ok) {
      const d = res.data;
      setMsg({
        type: "ok",
        text: d.test
          ? `টেস্ট ইমেইল পাঠানো হয়েছে (${testTo}) — ইনবক্স/স্প্যাম দেখুন।`
          : `${bn(d.sent)} জনকে ইমেইল পাঠানো হয়েছে (মোট ${bn(d.total)} জনের মধ্যে)।${d.skipped ? ` ${bn(d.skipped)} জনকে পাঠানো যায়নি — দৈনিক সীমা শেষ বা ঠিকানা ভুল। পরদিন আবার চেষ্টা করুন।` : ""}`,
      });
      setQuota(d.remaining);
    } else setMsg({ type: "err", text: res.message || "পাঠানো যায়নি।" });
  }

  const ready = subject.trim() && message.trim();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
        <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">সবাইকে একসাথে ইমেইল</h3>
        <div className="mt-3 space-y-3">
          <Field label="কাদের কাছে যাবে?">
            <select className="input" value={audience} onChange={(e) => setAudience(e.target.value)}>
              {audiences.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="বিষয় (Subject)">
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="যেমনঃ বিজয় কুইজের গুরুত্বপূর্ণ ঘোষণা" />
          </Field>
          <Field
            label="বার্তা"
            hint="লিংক লিখলেই (https://…) ইমেইলে ক্লিকযোগ্য হবে। নাম বসাতে চাইলে {name} লিখুন। লেখার বদলে লিংক দিতে: [এখানে ক্লিক করুন](https://example.com)"
          >
            <textarea className="input" rows={9} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={"আসসালামু আলাইকুম,\nআগামীকাল রাত ৮টায় কুইজ শুরু। লগইন করুন: https://your-site.netlify.app/student/login"} />
          </Field>

          <div className="rounded-xl bg-[var(--color-paper)] p-3">
            <p className="text-sm font-bold text-[var(--color-ink)]">আগে নিজেকে টেস্ট পাঠান</p>
            <div className="mt-2 flex gap-2">
              <input className="input" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="আপনার ইমেইল" />
              <Btn tone="ghost" disabled={busy || !ready || !testTo.trim()} onClick={() => send(true)}>টেস্ট</Btn>
            </div>
          </div>

          <Msg msg={msg} />
          <div className="flex flex-wrap items-center gap-3">
            <Btn tone="red" disabled={busy || !ready} onClick={() => setConfirm(true)}>{busy ? "পাঠানো হচ্ছে… (অপেক্ষা করুন)" : "✉ সবাইকে পাঠান"}</Btn>
            {quota !== null && <span className="text-xs text-[var(--color-text)]/65">আজ আরও {bn(quota)}টি ইমেইল পাঠানো যাবে</span>}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
        <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">প্রিভিউ</h3>
        <div className="mt-3 overflow-hidden rounded-xl border border-[var(--color-paper-line)]">
          <div className="border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)] px-4 py-3 text-white">
            <b>বিজয় কুইজ-২০২৬</b>
            <div className="text-xs text-[var(--color-marigold)]">অগ্রদূত-এর আয়োজনে</div>
          </div>
          <div className="p-4 text-sm leading-relaxed">
            <h4 className="bq-serif text-lg font-black text-[var(--color-ink)]">{subject || "বিষয়…"}</h4>
            <p className="mt-2">প্রিয় (নাম),</p>
            <div className="mt-2" dangerouslySetInnerHTML={{ __html: preview(message.replace(/\{name\}/g, "(নাম)")) || "<span style='opacity:.5'>বার্তা লিখলে এখানে দেখাবে…</span>" }} />
          </div>
        </div>
        <p className="mt-3 text-xs text-[var(--color-text)]/60">
          ইমেইল আপনার ডেটাবেজ Google অ্যাকাউন্ট থেকে যায়। সাধারণ Gmail-এ দিনে প্রায় ১০০টি, Workspace-এ ~১৫০০টি পাঠানো যায়; সীমা শেষ হলে বাকিদের পরদিন আবার পাঠাতে হবে (একই তালিকা বাছলে আগের জনেরাও আবার পাবে — তাই বড় তালিকা ভাগ করে ‘অংশ নেয়নি’-জাতীয় ফিল্টার ব্যবহার করুন)।
        </p>
      </section>

      {confirm && (
        <Confirm
          text={`‘${audiences.find((a) => a[0] === audience)?.[1]}’ তালিকার সবাইকে এই ইমেইল পাঠাবেন? পাঠানোর পর ফেরানো যাবে না।`}
          onYes={() => send(false)}
          onNo={() => setConfirm(false)}
          yesLabel="হ্যাঁ, পাঠান"
        />
      )}
    </div>
  );
}
