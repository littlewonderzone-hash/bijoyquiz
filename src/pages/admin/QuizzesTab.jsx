import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime, isoToLocalInput, localInputToIso } from "../../lib/format";
import { Badge, Btn, Confirm, Field, Modal, Msg } from "./ui";
import Loader from "../../components/Loader";

const DEFAULT_RULES = `১. পরীক্ষা শুরুর আগে নিয়মগুলো মনোযোগ দিয়ে পড়ুন। পরীক্ষা শুরু হলে স্ক্রিন ফুলস্ক্রিন মোডে চলে যাবে।
২. সবার প্রশ্ন ও অপশনের ক্রম আলাদা — তাই অন্যের সাথে মিলিয়ে লাভ নেই।
৩. একটি প্রশ্নের উত্তর একবার বেছে নিলে আর পরিবর্তন করা যাবে না।
৪. পরীক্ষা চলাকালীন অন্য ট্যাব বা অ্যাপে গেলে সতর্কতা দেওয়া হবে। ৩ বার সতর্কতার পর পরীক্ষা স্বয়ংক্রিয়ভাবে জমা হয়ে যাবে।
৫. কপি-পেস্ট, রাইট-ক্লিক, স্ক্রিনশট ও প্রিন্ট সম্পূর্ণ নিষিদ্ধ। এসব চেষ্টা অ্যাডমিন প্যানেলে লাইভ দেখা যায়।
৬. সন্দেহজনক কার্যকলাপ ধরা পড়লে আয়োজকরা পরীক্ষার মাঝেই আপনার পরীক্ষা বাতিল করতে পারেন।
৭. সময় শেষ হলে আপনার দেওয়া উত্তরগুলো স্বয়ংক্রিয়ভাবে জমা হবে।
৮. পরীক্ষা শেষে ফলাফল ও সঠিক উত্তর শিক্ষার্থীদের দেখানো হবে না; আয়োজকরা ফলাফল ঘোষণা করবেন।
৯. একই নম্বর পেলে যে কম সময়ে শেষ করবে (মিলিসেকেন্ডসহ) সে এগিয়ে থাকবে।`;

const blank = () => ({
  id: "",
  title: "বিজয় কুইজ-২০২৬",
  startAtLocal: "",
  durationMin: 20,
  questionCount: 20,
  marksPerQuestion: 1,
  negative: false,
  entryWindowMin: 10,
  maxTabSwitches: 3,
  rules: DEFAULT_RULES,
  status: "draft",
  sendEmail: true,
});

function timeState(q, now) {
  const start = new Date(q.startAt).getTime();
  const close = start + q.entryWindowMin * 60000;
  const end = close + q.durationMin * 60000;
  if (now < start) return ["আসছে", "gold"];
  if (now <= close) return ["লাইভ চলছে", "red"];
  if (now <= end) return ["শেষের দিকে", "blue"];
  return ["শেষ", "gray"];
}

export default function QuizzesTab({ call }) {
  const [rows, setRows] = useState(null);
  const [activeQ, setActiveQ] = useState(0);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const [mailing, setMailing] = useState("");
  const [mailNext, setMailNext] = useState({}); // কুইজ-আইডি → কোথা থেকে আবার শুরু

  const load = useCallback(async () => {
    const res = await call((t) => api.adminListQuizzes(t));
    if (res.ok) {
      setRows(res.data.quizzes);
      setActiveQ(res.data.activeQuestions);
    } else setMsg({ type: "err", text: res.message });
  }, [call]);

  useEffect(() => {
    load();
  }, [load]);

  function edit(q) {
    setForm({ ...blank(), ...q, startAtLocal: isoToLocalInput(q.startAt), sendEmail: false });
  }

  async function save() {
    const f = form;
    if (!f.title.trim()) return setMsg({ type: "err", text: "কুইজের নাম দিন।" });
    if (!f.startAtLocal) return setMsg({ type: "err", text: "কুইজের তারিখ ও সময় দিন।" });
    if (+f.questionCount < 1) return setMsg({ type: "err", text: "প্রশ্নসংখ্যা কমপক্ষে ১ হতে হবে।" });
    if (+f.questionCount > activeQ) return setMsg({ type: "err", text: `প্রশ্ন ব্যাংকে সক্রিয় প্রশ্ন আছে মাত্র ${bn(activeQ)}টি — এর বেশি প্রশ্ন সংখ্যা দেওয়া যাবে না।` });
    if (+f.durationMin < 1) return setMsg({ type: "err", text: "সময়কাল কমপক্ষে ১ মিনিট হতে হবে।" });
    setSaving(true);
    setMsg(null);
    const res = await call((t) =>
      api.adminSaveQuiz(t, {
        id: f.id,
        title: f.title.trim(),
        startAt: localInputToIso(f.startAtLocal),
        durationMin: +f.durationMin,
        questionCount: +f.questionCount,
        marksPerQuestion: +f.marksPerQuestion || 1,
        negative: !!f.negative,
        entryWindowMin: +f.entryWindowMin || 0,
        maxTabSwitches: +f.maxTabSwitches || 3,
        rules: f.rules,
        status: f.status,
        sendEmail: !!f.sendEmail,
      })
    );
    setSaving(false);
    if (res.ok) {
      setForm(null);
      const m = res.data?.mail;
      setMsg({ type: "ok", text: "কুইজ সংরক্ষিত হয়েছে।" + (m ? ` ইমেইল পাঠানো হয়েছে ${bn(m.sent)} জনকে${m.nextFrom !== null ? ` — আজকের সীমা শেষ, ${bn(m.total - m.nextFrom)} জন বাকি; তালিকায় ‘ইমেইল পাঠান’ চেপে বাকিদের পাঠান` : ""}।` : "") });
      if (m && m.nextFrom !== null) setMailNext((o) => ({ ...o, [res.data.id]: m.nextFrom }));
      load();
    } else setMsg({ type: "err", text: res.message || "সংরক্ষণ হয়নি।" });
  }

  async function sendMails(q) {
    setMailing(q.id);
    setMsg(null);
    const res = await call((t) => api.adminSendQuizEmails(t, q.id, mailNext[q.id] || 0));
    setMailing("");
    if (res.ok) {
      const d = res.data;
      setMailNext((o) => ({ ...o, [q.id]: d.nextFrom === null ? 0 : d.nextFrom }));
      setMsg({
        type: d.nextFrom === null ? "ok" : "err",
        text: `${bn(d.sent)} জনকে ইমেইল পাঠানো হয়েছে${d.failed ? `, ${bn(d.failed)}টি ঠিকানায় যায়নি` : ""}।` + (d.nextFrom !== null ? ` সব অ্যাকাউন্টের আজকের সীমা শেষ — ${bn(d.total - d.nextFrom)} জন বাকি। ‘বাকি ইমেইল পাঠান’ চাপুন (নতুন রিলে যোগ করে বা পরদিন)।` : " সবার কাছে সম্পন্ন ✓"),
      });
    } else setMsg({ type: "err", text: res.message });
    load();
  }

  async function doDelete() {
    const q = del;
    setDel(null);
    const res = await call((t) => api.adminDeleteQuiz(t, q.id));
    if (res.ok) {
      setRows((o) => o.filter((x) => x.id !== q.id));
      setMsg({ type: "ok", text: "কুইজ মুছে ফেলা হয়েছে।" });
    } else setMsg({ type: "err", text: res.message });
  }

  if (!rows && !msg) return <Loader />;
  const now = Date.now();

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="green">সক্রিয় প্রশ্ন ব্যাংকে: {bn(activeQ)}টি</Badge>
        <Btn tone="red" onClick={() => setForm(blank())}>+ নতুন লাইভ কুইজ</Btn>
        <Btn tone="ghost" onClick={load}>↻</Btn>
      </div>
      <div className="mt-3"><Msg msg={msg} /></div>

      <div className="mt-3 space-y-3">
        {(rows || []).map((q) => {
          const [ts, tone] = timeState(q, now);
          return (
            <div key={q.id} className="rounded-xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">{q.title}</h3>
                  <p className="mt-0.5 text-sm text-[var(--color-text)]/75">{fmtDateTime(q.startAt)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={q.status === "published" ? "green" : "gray"}>{q.status === "published" ? "প্রকাশিত" : "খসড়া"}</Badge>
                    {q.status === "published" && <Badge tone={tone}>{ts}</Badge>}
                    <Badge tone="blue">{bn(q.questionCount)}টি প্রশ্ন</Badge>
                    <Badge tone="blue">{bn(q.durationMin)} মিনিট</Badge>
                    <Badge tone="blue">প্রতি প্রশ্নে {bn(q.marksPerQuestion)}</Badge>
                    <Badge tone={q.negative ? "red" : "gray"}>{q.negative ? "নেগেটিভ ২৫%" : "নেগেটিভ নেই"}</Badge>
                    <Badge tone="gray">প্রবেশ {bn(q.entryWindowMin)} মি.</Badge>
                    {q.mailSentAt && <Badge tone="gold">ইমেইল গেছে ✓</Badge>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Btn tone="ghost" onClick={() => edit(q)}>এডিট</Btn>
                  <Btn tone="gold" disabled={mailing === q.id || q.status !== "published"} onClick={() => sendMails(q)} title={q.status !== "published" ? "আগে প্রকাশ করুন" : ""}>
                    {mailing === q.id ? "পাঠানো হচ্ছে…" : mailNext[q.id] ? "⏭ বাকি ইমেইল পাঠান" : "✉ ইমেইল পাঠান"}
                  </Btn>
                  <Btn tone="red" onClick={() => setDel(q)}>মুছুন</Btn>
                </div>
              </div>
            </div>
          );
        })}
        {rows?.length === 0 && <p className="py-8 text-center text-[var(--color-text)]/60">এখনো কোনো কুইজ নেই। ‘নতুন লাইভ কুইজ’ চেপে বানান।</p>}
      </div>

      {form && (
        <Modal title={form.id ? "কুইজ এডিট" : "নতুন লাইভ কুইজ"} onClose={() => setForm(null)} wide>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="কুইজের নাম">
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </Field>
            </div>
            <Field label="কুইজের তারিখ ও শুরুর সময় (বাংলাদেশ সময়)">
              <input type="datetime-local" className="input" value={form.startAtLocal} onChange={(e) => setForm({ ...form, startAtLocal: e.target.value })} />
            </Field>
            <Field label="পরীক্ষার সময় (মিনিট)" hint="প্রত্যেক শিক্ষার্থী নিজের শুরু থেকে এই সময় পাবে।">
              <input type="number" min="1" className="input" value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} />
            </Field>
            <Field label="প্রশ্নসংখ্যা" hint={`ব্যাংকের সক্রিয় প্রশ্ন ${bn(activeQ)}টি থেকে র‍্যান্ডমভাবে এতটি যাবে।`}>
              <input type="number" min="1" className="input" value={form.questionCount} onChange={(e) => setForm({ ...form, questionCount: e.target.value })} />
            </Field>
            <Field label="প্রতি প্রশ্নে নম্বর">
              <input type="number" min="0.25" step="0.25" className="input" value={form.marksPerQuestion} onChange={(e) => setForm({ ...form, marksPerQuestion: e.target.value })} />
            </Field>
            <Field label="প্রবেশের সময়সীমা (মিনিট)" hint="শুরুর পর এত মিনিটের মধ্যে ঢুকতে পারবে; তারপর আর নয়।">
              <input type="number" min="0" className="input" value={form.entryWindowMin} onChange={(e) => setForm({ ...form, entryWindowMin: e.target.value })} />
            </Field>
            <Field label="ট্যাব পরিবর্তনের সর্বোচ্চ সতর্কতা" hint="এতবার ট্যাব বদলালে স্বয়ংক্রিয় জমা।">
              <input type="number" min="1" className="input" value={form.maxTabSwitches} onChange={(e) => setForm({ ...form, maxTabSwitches: e.target.value })} />
            </Field>
            <div className="flex flex-col justify-center gap-2 rounded-xl border-2 border-[var(--color-paper-line)] bg-white p-3">
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" className="h-4 w-4 accent-[var(--color-redpen)]" checked={form.negative} onChange={(e) => setForm({ ...form, negative: e.target.checked })} />
                নেগেটিভ মার্কিং থাকবে (ভুল উত্তরে প্রশ্নের নম্বরের ২৫% কাটা যাবে)
              </label>
            </div>
            <div className="sm:col-span-2">
              <Field label="পরীক্ষার নিয়মাবলি (পরীক্ষা শুরুর আগে শিক্ষার্থীরা পড়ে তারপর শুরু করবে)">
                <textarea className="input" rows={9} value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} />
              </Field>
            </div>
            <Field label="অবস্থা">
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">খসড়া (শিক্ষার্থীরা দেখবে না)</option>
                <option value="published">প্রকাশিত (শিক্ষার্থীর আইডিতে দেখাবে ও কাউন্টডাউন চলবে)</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 self-end rounded-xl border-2 border-[var(--color-paper-line)] bg-white p-3 text-sm font-bold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={form.sendEmail} onChange={(e) => setForm({ ...form, sendEmail: e.target.checked })} />
              সংরক্ষণের সময় কনফার্মড সবাইকে তারিখ জানিয়ে ইমেইল পাঠান
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Btn tone="ghost" onClick={() => setForm(null)}>বাতিল</Btn>
            <Btn tone="red" disabled={saving} onClick={save}>{saving ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
          </div>
        </Modal>
      )}

      {del && <Confirm text={`‘${del.title}’ কুইজটি এবং এর সব পরীক্ষার ডেটা মুছে ফেলবেন? এটা ফেরানো যাবে না।`} onYes={doDelete} onNo={() => setDel(null)} yesLabel="হ্যাঁ, মুছুন" />}
    </div>
  );
}
