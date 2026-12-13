import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { Badge, Btn, Confirm, Field, Msg } from "./ui";

const BASE_AUDIENCES = [
  ["all", "সব নিবন্ধিত (পেন্ডিং, কনফার্মড, রিজেক্টেড — সবাই)"],
  ["confirmed", "শুধু কনফার্মড"],
  ["pending", "শুধু পেন্ডিং"],
  ["rejected", "শুধু রিজেক্টেড"],
];

// ইমেইলের লেখাকে প্রিভিউর জন্য HTML করা (সার্ভারের মতোই: লিংক ক্লিকযোগ্য, [লেখা](লিংক) সমর্থিত)
function preview(text) {
  const btn = (label, bg) => `<span style="display:inline-block;background:${bg};color:#fff;padding:8px 18px;border-radius:8px;font-weight:bold">${label}</span>`;
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g, (m, label, u1, u2) => {
      if (u1) return `<a style="color:#c8102e;font-weight:bold">${label}</a>`;
      return `<a style="color:#c8102e;font-weight:bold">${u2}</a>`;
    })
    .replace(/\{login\}/g, btn("লগইন করুন", "#064b36"))
    .replace(/\{register\}/g, btn("নিবন্ধন করুন", "#c8102e"))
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
  const [nextFrom, setNextFrom] = useState(null); // কোটা/সময় শেষে থেমে গেলে এখান থেকে আবার শুরু
  const [relayVer, setRelayVer] = useState(0);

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

  async function send(test, from = 0) {
    setBusy(true);
    setMsg(null);
    setConfirm(false);
    const res = await call((t) => api.adminSendBulkEmail(t, { audience, subject, message, from, testTo: test ? testTo.trim() : "" }));
    setBusy(false);
    if (res.ok) {
      const d = res.data;
      if (d.test) {
        setMsg({ type: "ok", text: `টেস্ট ইমেইল পাঠানো হয়েছে (${testTo}) — ইনবক্স/স্প্যাম দেখুন।` });
      } else {
        setNextFrom(d.nextFrom);
        setMsg({
          type: d.nextFrom === null ? "ok" : "err",
          text:
            `${bn(d.sent)} জনকে ইমেইল পাঠানো হয়েছে (তালিকায় মোট ${bn(d.total)} জন)।` +
            (d.failed ? ` ${bn(d.failed)}টি ঠিকানায় যায়নি (ঠিকানা ভুল হতে পারে)।` : "") +
            (d.nextFrom !== null ? ` আজকের ইমেইল-সীমা বা সময় শেষ হয়ে গেছে — ${bn(d.total - d.nextFrom)} জন বাকি আছে। নিচের ‘বাকিদের পাঠান’ বাটন চাপুন (নতুন রিলে যোগ করেও চাপতে পারেন; আগের কেউ আবার পাবে না)।` : " সবার কাছে পাঠানো সম্পন্ন ✓"),
        });
      }
      setQuota(d.remaining);
      setRelayVer((v) => v + 1);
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
            hint="লিংক লিখলেই (https://…) ইমেইলে ক্লিকযোগ্য হবে। {login} লিখলে সেখানে ‘লগইন করুন’ বাটন, {register} লিখলে ‘নিবন্ধন করুন’ বাটন, {name} লিখলে নাম বসবে। লেখার বদলে লিংক দিতে: [এখানে ক্লিক করুন](https://example.com)"
          >
            <textarea className="input" rows={9} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={"আসসালামু আলাইকুম,\nআগামীকাল রাত ৮টায় কুইজ শুরু। নিচের বাটনে চেপে লগইন করুন:\n{login}"} />
          </Field>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[var(--color-ink)]">দ্রুত বসান:</span>
            {[["{login}", "লগইন বাটন"], ["{register}", "নিবন্ধন বাটন"], ["{name}", "নাম"]].map(([tag, l]) => (
              <button key={tag} type="button" onClick={() => setMessage((m) => m + (m && !m.endsWith("\n") && !m.endsWith(" ") ? " " : "") + tag)} className="rounded-full border-2 border-[var(--color-ink)]/30 bg-white px-2.5 py-0.5 font-bold text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-white">
                {tag} <span className="font-normal opacity-70">({l})</span>
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-[var(--color-paper)] p-3">
            <p className="text-sm font-bold text-[var(--color-ink)]">আগে নিজেকে টেস্ট পাঠান</p>
            <div className="mt-2 flex gap-2">
              <input className="input" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="আপনার ইমেইল" />
              <Btn tone="ghost" disabled={busy || !ready || !testTo.trim()} onClick={() => send(true)}>টেস্ট</Btn>
            </div>
          </div>

          <Msg msg={msg} />
          <div className="flex flex-wrap items-center gap-3">
            <Btn tone="red" disabled={busy || !ready} onClick={() => { setNextFrom(null); setConfirm(true); }}>{busy ? "পাঠানো হচ্ছে… (অপেক্ষা করুন)" : "✉ সবাইকে পাঠান"}</Btn>
            {nextFrom !== null && !busy && (
              <Btn tone="gold" onClick={() => send(false, nextFrom)}>⏭ বাকিদের পাঠান</Btn>
            )}
            {quota !== null && <span className="text-xs text-[var(--color-text)]/65">সব অ্যাকাউন্ট মিলিয়ে আজ আরও {bn(quota)}টি ইমেইল পাঠানো যাবে</span>}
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

      <div className="lg:col-span-2">
        <RelayManager call={call} version={relayVer} />
      </div>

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

function RelayManager({ call, version }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ label: "", url: "", secret: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testIdx, setTestIdx] = useState(null);
  const [testTo, setTestTo] = useState("");

  async function load() {
    const res = await call((t) => api.adminListRelays(t));
    if (res.ok) setData(res.data);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  async function add() {
    setBusy(true);
    setMsg(null);
    const res = await call((t) => api.adminAddRelay(t, form));
    setBusy(false);
    if (res.ok) {
      setForm({ label: "", url: "", secret: "" });
      setMsg({ type: "ok", text: "রিলে যোগ হয়েছে ✓ — এখন থেকে মূল অ্যাকাউন্টের সীমা শেষ হলে এখান থেকেও ইমেইল যাবে।" });
      load();
    } else setMsg({ type: "err", text: res.message });
  }

  async function del(i) {
    await call((t) => api.adminDeleteRelay(t, i));
    load();
  }

  async function test(i) {
    setMsg(null);
    const res = await call((t) => api.adminTestRelay(t, i, testTo.trim()));
    setMsg(res.ok ? { type: "ok", text: `টেস্ট ইমেইল গেছে (${testTo}) — ইনবক্স/স্প্যাম দেখুন।` } : { type: "err", text: res.message });
    setTestIdx(null);
  }

  return (
    <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
      <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">ইমেইল অ্যাকাউন্ট (রিলে) — দৈনিক সীমা বাড়ানোর জন্য</h3>
      <p className="mt-1 text-xs text-[var(--color-text)]/65">
        একটা Gmail অ্যাকাউন্ট দিনে ~১০০টি ইমেইল পাঠাতে পারে। অতিরিক্ত Gmail অ্যাকাউন্টে <b>MailRelay.gs</b> বসিয়ে এখানে যোগ করলে মূল অ্যাকাউন্টের সীমা শেষ হলে স্বয়ংক্রিয়ভাবে পরের অ্যাকাউন্ট থেকে ইমেইল যাবে। (ধাপগুলো README_BN.md-তে আছে।)
      </p>

      {!data ? (
        <p className="mt-3 text-sm text-[var(--color-text)]/60">লোড হচ্ছে…</p>
      ) : (
        <ul className="mt-3 space-y-2">
          <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--color-paper)] px-3 py-2 text-sm">
            <span className="font-semibold">⭐ মূল অ্যাকাউন্ট {data.mainEmail && <span className="font-normal text-[var(--color-text)]/60">({data.mainEmail})</span>}</span>
            <Badge tone={data.mainRemaining > 0 ? "green" : "red"}>আজ বাকি {bn(data.mainRemaining)}টি</Badge>
          </li>
          {data.relays.map((r) => (
            <li key={r.index} className="rounded-lg bg-[var(--color-paper)] px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{r.label} <span className="font-normal text-[var(--color-text)]/50">{r.host}</span></span>
                <div className="flex items-center gap-2">
                  {r.ok ? <Badge tone={r.remaining > 0 ? "green" : "red"}>আজ বাকি {bn(r.remaining)}টি</Badge> : <Badge tone="red">সংযোগ নেই</Badge>}
                  <button className="text-xs font-bold text-[var(--color-bluepen)]" onClick={() => setTestIdx(testIdx === r.index ? null : r.index)}>টেস্ট</button>
                  <button className="text-xs font-bold text-[var(--color-redpen)]" onClick={() => del(r.index)}>সরান</button>
                </div>
              </div>
              {!r.ok && <p className="mt-1 text-xs text-[var(--color-redpen)]">{r.error}</p>}
              {testIdx === r.index && (
                <div className="mt-2 flex gap-2">
                  <input className="input !py-1.5" type="email" placeholder="যে ইমেইলে টেস্ট যাবে" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
                  <Btn tone="ink" disabled={!testTo.trim()} onClick={() => test(r.index)}>পাঠান</Btn>
                </div>
              )}
            </li>
          ))}
          {data.relays.length === 0 && <li className="text-sm text-[var(--color-text)]/55">এখনো কোনো রিলে যোগ করা হয়নি।</li>}
        </ul>
      )}

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <input className="input" placeholder="নাম (যেমনঃ রিলে ২)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input className="input" placeholder="রিলের Web app URL (…/exec)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        <input className="input" placeholder="গোপন কোড (RELAY_SECRET)" value={form.secret} onChange={(e) => setForm({ ...form, secret: e.target.value })} autoComplete="off" />
      </div>
      <div className="mt-2"><Msg msg={msg} /></div>
      <Btn tone="red" className="mt-2" disabled={busy || !form.url.trim() || !form.secret.trim()} onClick={add}>{busy ? "যাচাই হচ্ছে…" : "+ রিলে যোগ করুন"}</Btn>
    </section>
  );
}
