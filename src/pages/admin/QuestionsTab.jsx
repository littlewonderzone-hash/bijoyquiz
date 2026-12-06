import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { bn, OPTION_LABELS } from "../../lib/format";
import { compressImage, fileToDataUrl, toDirectImageUrl } from "../../lib/image";
import { Badge, Btn, Confirm, Field, Modal, Msg } from "./ui";
import Loader from "../../components/Loader";

const blank = () => ({ id: "", text: "", imageUrl: "", imageData: "", removeImage: false, options: ["", "", "", ""], correct: 0, active: true, fixedOrder: false });

export default function QuestionsTab({ call }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const [bulk, setBulk] = useState(false);

  const load = useCallback(async () => {
    const res = await call((t) => api.adminListQuestions(t));
    if (res.ok) setRows(res.data);
    else setMsg({ type: "err", text: res.message });
  }, [call]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || []).filter((r) => !s || (r.text + " " + r.options.join(" ")).toLowerCase().includes(s));
  }, [rows, q]);

  const activeCount = (rows || []).filter((r) => r.active).length;

  function edit(r) {
    setForm({ ...blank(), ...r, imageData: "", removeImage: false, options: [...r.options] });
  }

  async function pickImage(file) {
    if (!file) return;
    const data = await compressImage(await fileToDataUrl(file), 1200, 0.78);
    setForm((f) => ({ ...f, imageData: data, removeImage: false }));
  }

  async function save() {
    if (!form.text.trim() && !form.imageData && !form.imageUrl) return setMsg({ type: "err", text: "প্রশ্নের লেখা বা ছবি — অন্তত একটা দিন।" });
    const opts = form.options.map((o) => o.trim());
    if (opts.filter(Boolean).length < 2) return setMsg({ type: "err", text: "কমপক্ষে ২টি অপশন দিন।" });
    if (!opts[form.correct]) return setMsg({ type: "err", text: "সঠিক উত্তর হিসেবে যেটা বেছেছেন সেই অপশনটা ফাঁকা।" });
    setSaving(true);
    setMsg(null);
    const res = await call((t) => api.adminSaveQuestion(t, { ...form, options: opts }));
    setSaving(false);
    if (res.ok) {
      setForm(null);
      setMsg({ type: "ok", text: "প্রশ্ন সংরক্ষিত হয়েছে।" });
      load();
    } else setMsg({ type: "err", text: res.message || "সংরক্ষণ হয়নি।" });
  }

  async function toggle(r) {
    const res = await call((t) => api.adminToggleQuestion(t, r.id, !r.active));
    if (res.ok) setRows((old) => old.map((x) => (x.id === r.id ? { ...x, active: !r.active } : x)));
  }

  async function doDelete() {
    const r = del;
    setDel(null);
    const res = await call((t) => api.adminDeleteQuestion(t, r.id));
    if (res.ok) setRows((old) => old.filter((x) => x.id !== r.id));
    else setMsg({ type: "err", text: res.message });
  }

  if (!rows && !msg) return <Loader />;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="blue">মোট {bn((rows || []).length)}টি</Badge>
        <Badge tone="green">সক্রিয় {bn(activeCount)}টি</Badge>
        <input className="input !w-56 !py-1.5" placeholder="প্রশ্ন খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn tone="red" onClick={() => setForm(blank())}>+ নতুন প্রশ্ন</Btn>
        <Btn tone="gold" onClick={() => setBulk(true)}>📋 একসাথে অনেক প্রশ্ন (পেস্ট)</Btn>
        <Btn tone="ghost" onClick={load}>↻</Btn>
      </div>
      <p className="mt-2 text-xs text-[var(--color-text)]/65">
        শুধু MCQ যোগ করা যায় (ছবিসহ)। কুইজ বানানোর সময় যত প্রশ্নই ব্যাংকে থাকুক, আপনি যতটি দেবেন ততটি প্রশ্ন সক্রিয় প্রশ্ন থেকে র‍্যান্ডমভাবে প্রত্যেক পরীক্ষার্থীর কাছে যাবে।
      </p>
      <div className="mt-3"><Msg msg={msg} /></div>

      <div className="mt-3 space-y-2.5">
        {shown.map((r, i) => (
          <div key={r.id} className={`rounded-xl border-2 bg-white p-3.5 ${r.active ? "border-[var(--color-ink)]/25" : "border-dashed border-[var(--color-text)]/25 opacity-70"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--color-text)]/50">#{bn(i + 1)} {!r.active && <Badge tone="gray">নিষ্ক্রিয়</Badge>} {r.fixedOrder && <Badge tone="blue">অপশন ক্রম স্থির</Badge>}</p>
                <p className="bq-q mt-1 whitespace-pre-wrap font-semibold">{r.text}</p>
                {r.imageUrl && <img src={toDirectImageUrl(r.imageUrl)} alt="" className="mt-2 max-h-32 rounded-lg border border-[var(--color-paper-line)]" />}
                <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  {r.options.map((o, oi) => (
                    <li key={oi} className={`rounded-md px-2 py-1 ${oi === r.correct ? "bg-[var(--color-greenpen)]/15 font-bold text-[var(--color-greenpen)]" : "bg-[var(--color-paper)]"}`}>
                      {OPTION_LABELS[oi]}. {o} {oi === r.correct && "✓"}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-1.5">
                <Btn tone="ghost" onClick={() => edit(r)}>এডিট</Btn>
                <Btn tone="ghost" onClick={() => toggle(r)}>{r.active ? "নিষ্ক্রিয়" : "সক্রিয়"}</Btn>
                <Btn tone="red" onClick={() => setDel(r)}>মুছুন</Btn>
              </div>
            </div>
          </div>
        ))}
        {shown.length === 0 && <p className="py-8 text-center text-[var(--color-text)]/60">কোনো প্রশ্ন নেই। ‘নতুন প্রশ্ন’ চেপে শুরু করুন।</p>}
      </div>

      {form && (
        <Modal title={form.id ? "প্রশ্ন এডিট" : "নতুন MCQ প্রশ্ন"} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="প্রশ্ন">
              <textarea className="input" rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="প্রশ্নটি লিখুন…" />
            </Field>

            <Field label="প্রশ্নের ছবি (ঐচ্ছিক)" hint="ক্যামেরায় তুলে বা গ্যালারি থেকে দিন। ছবি স্বয়ংক্রিয়ভাবে ছোট করে আপলোড হয়।">
              <input type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0])} className="input" />
            </Field>
            {(form.imageData || (form.imageUrl && !form.removeImage)) && (
              <div className="flex items-start gap-3">
                <img src={form.imageData || toDirectImageUrl(form.imageUrl)} alt="" className="max-h-36 rounded-lg border border-[var(--color-paper-line)]" />
                <Btn tone="ghost" onClick={() => setForm({ ...form, imageData: "", removeImage: true })}>ছবি সরান ✕</Btn>
              </div>
            )}

            <div>
              <p className="mb-1 text-sm font-semibold text-[var(--color-ink)]">অপশনসমূহ — সঠিক উত্তরটির পাশের গোল বাটনে টিক দিন</p>
              <div className="space-y-2">
                {form.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="radio" name="correct" checked={form.correct === i} onChange={() => setForm({ ...form, correct: i })} className="h-5 w-5 accent-[var(--color-greenpen)]" />
                    <span className="w-6 font-bold text-[var(--color-ink)]">{OPTION_LABELS[i]}.</span>
                    <input className="input !py-1.5" value={o} onChange={(e) => setForm({ ...form, options: form.options.map((x, xi) => (xi === i ? e.target.value : x)) })} placeholder={`অপশন ${bn(i + 1)}`} />
                    {form.options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const options = form.options.filter((_, xi) => xi !== i);
                          setForm({ ...form, options, correct: form.correct === i ? 0 : form.correct > i ? form.correct - 1 : form.correct });
                        }}
                        className="h-8 w-8 flex-none rounded-lg bg-[var(--color-redpen)]/10 font-bold text-[var(--color-redpen)]"
                        aria-label="অপশন সরান"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {form.options.length < 6 && (
                <button type="button" onClick={() => setForm({ ...form, options: [...form.options, ""] })} className="mt-2 text-sm font-bold text-[var(--color-bluepen)]">+ আরেকটা অপশন</button>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={form.fixedOrder} onChange={(e) => setForm({ ...form, fixedOrder: e.target.checked })} />
              অপশনের ক্রম এলোমেলো করবেন না (যেমন ‘সবগুলো সঠিক’ থাকলে এটা টিক দিন)
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              প্রশ্নটি সক্রিয় (কুইজে আসতে পারবে)
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Btn tone="ghost" onClick={() => setForm(null)}>বাতিল</Btn>
              <Btn tone="red" disabled={saving} onClick={save}>{saving ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {del && <Confirm text={`এই প্রশ্নটি মুছে ফেলবেন? (পুরনো কুইজের ফলাফলের বিস্তারিত দেখাতে এই প্রশ্ন আর পাওয়া যাবে না — বিকল্প হিসেবে ‘নিষ্ক্রিয়’ করতে পারেন।)`} onYes={doDelete} onNo={() => setDel(null)} yesLabel="হ্যাঁ, মুছুন" />}

      {bulk && <BulkImport call={call} onClose={() => setBulk(false)} onDone={(m) => { setBulk(false); setMsg(m); load(); }} />}
    </div>
  );
}

/** প্রতি লাইনে একটা প্রশ্ন:  প্রশ্ন | ক | খ | গ | ঘ | সঠিক (১-৪ বা ক/খ/গ/ঘ)  — আলাদা করার চিহ্ন | অথবা ট্যাব */
function BulkImport({ call, onClose, onDone }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  function parse() {
    const items = [];
    const errors = [];
    text.split(/\r?\n/).forEach((line, li) => {
      if (!line.trim()) return;
      const parts = line.includes("|") ? line.split("|") : line.split("\t");
      const cells = parts.map((c) => c.trim());
      if (cells.length < 4) return errors.push(`লাইন ${bn(li + 1)}: কমপক্ষে প্রশ্ন + ২টি অপশন + সঠিক উত্তর লাগবে`);
      const ansRaw = cells[cells.length - 1];
      const options = cells.slice(1, -1).filter(Boolean);
      const labelIdx = OPTION_LABELS.indexOf(ansRaw);
      const digit = parseInt(String(ansRaw).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)), 10);
      const correct = labelIdx >= 0 ? labelIdx : !isNaN(digit) ? digit - 1 : -1;
      if (options.length < 2 || options.length > 6) return errors.push(`লাইন ${bn(li + 1)}: অপশন ২–৬টি হতে হবে`);
      if (correct < 0 || correct >= options.length) return errors.push(`লাইন ${bn(li + 1)}: সঠিক উত্তরের নম্বর/অক্ষর বোঝা যায়নি`);
      items.push({ text: cells[0], options, correct, active: true, fixedOrder: false });
    });
    return { items, errors };
  }

  async function go() {
    const { items, errors } = parse();
    if (errors.length) return setErr(errors.slice(0, 5).join("\n"));
    if (!items.length) return setErr("কোনো প্রশ্ন পাওয়া যায়নি।");
    setBusy(true);
    const res = await call((t) => api.adminImportQuestions(t, items));
    setBusy(false);
    if (res.ok) onDone({ type: "ok", text: `${bn(res.data.added)}টি প্রশ্ন যোগ হয়েছে।` });
    else setErr(res.message || "ইমপোর্ট হয়নি।");
  }

  return (
    <Modal title="একসাথে অনেক প্রশ্ন যোগ করুন" onClose={onClose} wide>
      <p className="text-sm">
        প্রতি লাইনে একটা প্রশ্ন, এই ফরম্যাটে (আলাদা করার চিহ্ন <b>|</b>):
      </p>
      <pre className="mt-2 overflow-auto rounded-lg bg-[var(--color-ink)] p-3 text-xs text-[var(--color-paper)]">{`বাংলাদেশের জাতীয় ফুল কোনটি? | গোলাপ | শাপলা | জবা | রজনীগন্ধা | খ
বিজয় দিবস কত তারিখে? | ২৬ মার্চ | ১৬ ডিসেম্বর | ২১ ফেব্রুয়ারি | ১৭ এপ্রিল | ২`}</pre>
      <p className="mt-1 text-xs text-[var(--color-text)]/65">শেষ ঘরে সঠিক উত্তর: ক/খ/গ/ঘ অথবা ১/২/৩/৪। Excel/Sheet থেকে কপি করলেও (ট্যাব দিয়ে আলাদা) চলবে। ছবি যোগ করতে পরে প্রশ্নটি এডিট করুন।</p>
      <textarea className="input mt-3 font-mono text-sm" rows={10} value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} />
      {err && <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--color-redpen)]/10 p-2 text-xs text-[var(--color-redpen)]">{err}</pre>}
      <div className="mt-3 flex justify-end gap-2">
        <Btn tone="ghost" onClick={onClose}>বাতিল</Btn>
        <Btn tone="red" disabled={busy || !text.trim()} onClick={go}>{busy ? "যোগ হচ্ছে…" : "প্রশ্নগুলো যোগ করুন"}</Btn>
      </div>
    </Modal>
  );
}
