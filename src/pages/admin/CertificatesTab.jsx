import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { certFileName, certificatePdf, processSignatureFile } from "../../lib/certRender";
import { downloadBlob } from "../../lib/pdf";
import CertPreview from "../../components/CertPreview";
import { DEFAULT_TEXTS } from "../../lib/certificate";
import { Badge, Btn, Confirm, Field, Msg } from "./ui";
import Loader from "../../components/Loader";

const CHUNK = 80; // একটা PDF-এ সর্বোচ্চ কতটি সনদ (মেমরি বাঁচাতে)

export default function CertificatesTab({ call }) {
  const [sigs, setSigs] = useState(null);
  const [quizzes, setQuizzes] = useState(null);
  const [quizId, setQuizId] = useState("");
  const [cfg, setCfg] = useState(null);
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState(null); // স্বাক্ষর যোগ/এডিট ফর্ম
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState("");
  const [texts, setTexts] = useState(null); // সম্পাদনার লেখা (সব ঘর)
  const [textMsg, setTextMsg] = useState(null);

  const loadSigs = useCallback(async () => {
    const res = await call((t) => api.adminListSignatories(t));
    if (res.ok) setSigs(res.data);
  }, [call]);

  const loadQuizzes = useCallback(async () => {
    const res = await call((t) => api.adminListQuizzes(t));
    if (res.ok) {
      const list = res.data.quizzes;
      setQuizzes(list);
      setQuizId((cur) => cur || (list[0] && list[0].id) || "");
    } else setQuizzes([]);
  }, [call]);

  useEffect(() => {
    loadSigs();
    loadQuizzes();
  }, [loadSigs, loadQuizzes]);

  const quiz = useMemo(() => (quizzes || []).find((q) => q.id === quizId), [quizzes, quizId]);

  useEffect(() => {
    if (quiz) setCfg({ certPublished: !!quiz.certPublished, certAuto: !!quiz.certAuto, certWinners: quiz.certWinners ?? 3, certSigners: [...(quiz.certSigners || [])] });
  }, [quiz]);

  const loadRows = useCallback(async () => {
    if (!quizId) return;
    setRows(null);
    const res = await call((t) => api.adminQuizResults(t, quizId));
    if (res.ok) setRows(res.data.rows.filter((r) => ["submitted", "auto_submitted", "timeout"].includes(r.status)));
    else setRows([]);
  }, [call, quizId]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  /* ---------- স্বাক্ষর ---------- */
  async function pickFile(file) {
    if (!file) return;
    setFormErr("");
    try {
      const { dataUrl, hasBackground } = await processSignatureFile(file);
      setForm((f) => ({ ...f, imageData: dataUrl, hasBackground }));
    } catch (e) {
      setFormErr(e.message || "ছবি প্রক্রিয়া করা যায়নি");
    }
  }

  async function saveSig() {
    setSaving(true);
    setFormErr("");
    const res = await call((t) => api.adminSaveSignatory(t, { id: form.id || "", name: form.name, designation: form.designation, imageData: form.imageData || "" }));
    setSaving(false);
    if (res.ok) {
      setForm(null);
      setMsg({ type: "ok", text: "স্বাক্ষর সংরক্ষিত হয়েছে।" });
      loadSigs();
    } else setFormErr(res.message || "সংরক্ষণ হয়নি");
  }

  async function doDelete() {
    const s = del;
    setDel(null);
    const res = await call((t) => api.adminDeleteSignatory(t, s.id));
    if (res.ok) {
      setMsg({ type: "ok", text: "স্বাক্ষর মুছে ফেলা হয়েছে।" });
      loadSigs();
      loadQuizzes();
    } else setMsg({ type: "err", text: res.message });
  }

  /* ---------- কুইজ কনফিগ ---------- */
  function toggleSigner(id) {
    setCfg((c) => {
      const has = c.certSigners.includes(id);
      return { ...c, certSigners: has ? c.certSigners.filter((x) => x !== id) : [...c.certSigners, id].slice(0, 3) };
    });
  }

  async function saveCfg() {
    setSaving(true);
    setMsg(null);
    const res = await call((t) => api.adminSaveCertConfig(t, { quizId, ...cfg, certWinners: +cfg.certWinners || 0 }));
    setSaving(false);
    if (res.ok) {
      setMsg({ type: "ok", text: "সনদ-সেটিংস সংরক্ষিত হয়েছে।" });
      await loadQuizzes();
    } else setMsg({ type: "err", text: res.message });
  }

  async function sendMails() {
    setBusy("mail");
    setMsg(null);
    const res = await call((t) => api.adminSendCertEmails(t, quizId, 0));
    setBusy("");
    if (res.ok) {
      const d = res.data;
      setMsg({
        type: d.nextFrom === null ? "ok" : "err",
        text: `${bn(d.sent)} জনকে সনদের ইমেইল পাঠানো হয়েছে।` + (d.failed ? ` ${bn(d.failed)}টি ঠিকানায় যায়নি।` : "") + (d.nextFrom !== null ? ` ইমেইল-সীমা শেষ — ${bn(d.total - d.nextFrom)} জন বাকি; ‘বাকিদের পাঠান’ চাপুন।` : ""),
      });
      if (d.nextFrom !== null) setMailNext(d.nextFrom);
      else setMailNext(null);
      loadQuizzes();
    } else setMsg({ type: "err", text: res.message });
  }
  const [mailNext, setMailNext] = useState(null);
  async function sendRest() {
    setBusy("mail");
    const res = await call((t) => api.adminSendCertEmails(t, quizId, mailNext));
    setBusy("");
    if (res.ok) {
      const d = res.data;
      setMailNext(d.nextFrom);
      setMsg({ type: d.nextFrom === null ? "ok" : "err", text: `আরও ${bn(d.sent)} জনকে পাঠানো হয়েছে।` + (d.nextFrom !== null ? ` এখনও ${bn(d.total - d.nextFrom)} জন বাকি।` : " সবার কাছে সম্পন্ন ✓") });
      loadQuizzes();
    } else setMsg({ type: "err", text: res.message });
  }

  /* ---------- প্রিভিউ ও PDF ---------- */
  useEffect(() => {
    call((t) => api.adminGetCertText(t)).then((r) => r.ok && setTexts({ ...DEFAULT_TEXTS, ...r.data }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveTexts(reset) {
    const payload = reset ? {} : texts;
    const res = await call((t) => api.adminSaveCertText(t, payload));
    if (res.ok) {
      setTexts({ ...DEFAULT_TEXTS, ...res.data });
      setTextMsg({ type: "ok", text: reset ? "ডিফল্ট লেখায় ফেরানো হয়েছে।" : "সনদের লেখা সংরক্ষিত হয়েছে — নতুন ডাউনলোড/প্রিভিউতে এটাই দেখাবে।" });
    } else setTextMsg({ type: "err", text: res.message });
  }

  function samplePayload(kind) {
    const chosen = cfg.certSigners.map((id) => (sigs || []).find((s) => s.id === id)).filter(Boolean);
    return {
      kind,
      quiz: { title: quiz.title, startAt: quiz.startAt },
      siteUrl: "",
      texts: Object.fromEntries(Object.entries(texts || {}).filter(([, v]) => String(v).trim())),
      signers: chosen.map((s) => ({ name: s.name, designation: s.designation, imageData: s.imageData })),
      items: [{ id: "sample", name: "নমুনা শিক্ষার্থীর নাম", className: "দশম", institution: "নমুনা বিদ্যালয়", rank: 1, serial: "BQ26-SAMPLE00" }],
    };
  }

  async function fetchPayload(kind, ids) {
    const res = await call((t) => api.adminCertificateBatch(t, { quizId, kind, ids }));
    if (!res.ok) {
      setMsg({ type: "err", text: res.message });
      return null;
    }
    return res.data;
  }

  async function previewFor(row, kind) {
    setBusy(row.id + kind);
    const p = await fetchPayload(kind, [row.id]);
    setBusy("");
    if (p) setPreview({ payload: p, item: p.items[0] });
  }

  async function pdfFor(row, kind) {
    setBusy(row.id + kind + "pdf");
    const p = await fetchPayload(kind, [row.id]);
    if (p) {
      try {
        downloadBlob(await certificatePdf(p, [p.items[0]]), certFileName(kind, row.name));
      } catch {
        setMsg({ type: "err", text: "PDF তৈরি করা যায়নি।" });
      }
    }
    setBusy("");
  }

  async function bulk(kind) {
    setBusy("bulk" + kind);
    setMsg(null);
    const p = await fetchPayload(kind);
    if (p) {
      const parts = Math.ceil(p.items.length / CHUNK);
      for (let i = 0; i < parts; i++) {
        const items = p.items.slice(i * CHUNK, (i + 1) * CHUNK);
        try {
          const blob = await certificatePdf(p, items, { onProgress: (n, t) => setProgress(`পর্ব ${bn(i + 1)}/${bn(parts)} — ${bn(n)}/${bn(t)} সনদ তৈরি হচ্ছে…`) });
          downloadBlob(blob, certFileName(kind, kind === "winner" ? "সব-বিজয়ী" : "সব-অংশগ্রহণকারী", parts > 1 ? `-পর্ব${i + 1}` : ""));
        } catch {
          setMsg({ type: "err", text: "PDF তৈরি করতে সমস্যা হয়েছে — সনদ কম করে চেষ্টা করুন।" });
          break;
        }
        await new Promise((r) => setTimeout(r, 600));
      }
      setMsg((m) => m || { type: "ok", text: `${bn(p.items.length)}টি সনদের PDF ডাউনলোড হয়েছে।` });
    }
    setProgress("");
    setBusy("");
  }

  if (!sigs || !quizzes) return <Loader />;
  const winnersN = quiz ? quiz.certWinners : 0;

  return (
    <div className="space-y-6">
      <Msg msg={msg} />

      {/* ============ ১) স্বাক্ষর ============ */}
      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">✍ স্বাক্ষরকারী (সর্বোচ্চ ৩ জন)</h3>
          {sigs.length < 3 && !form && <Btn tone="red" onClick={() => { setForm({ id: "", name: "", designation: "", imageData: "" }); setFormErr(""); }}>+ স্বাক্ষর যোগ করুন</Btn>}
        </div>
        <p className="mt-1 text-xs text-[var(--color-text)]/65">স্বাক্ষরের <b>PNG ছবি (ব্যাকগ্রাউন্ড স্বচ্ছ/transparent)</b> দিন; নিচে নাম ও পদবি লিখুন — সনদে স্বাক্ষরের ঠিক নিচে এগুলো ছাপা হবে।</p>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {sigs.map((s) => (
            <div key={s.id} className="rounded-xl border-2 border-[var(--color-paper-line)] p-3 text-center">
              <div className="grid h-24 place-items-center rounded-lg bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
                {s.imageData ? <img src={s.imageData} alt="স্বাক্ষর" className="max-h-20 max-w-full object-contain" /> : <span className="text-xs text-[var(--color-text)]/50">ছবি নেই</span>}
              </div>
              <p className="mt-2 font-display font-bold text-[var(--color-ink)]">{s.name}</p>
              <p className="text-xs text-[var(--color-text)]/70">{s.designation}</p>
              <div className="mt-2 flex justify-center gap-2">
                <Btn tone="ghost" onClick={() => { setForm({ id: s.id, name: s.name, designation: s.designation, imageData: "", preview: s.imageData }); setFormErr(""); }}>এডিট</Btn>
                <Btn tone="red" onClick={() => setDel(s)}>মুছুন</Btn>
              </div>
            </div>
          ))}
          {sigs.length === 0 && <p className="col-span-full py-4 text-center text-sm text-[var(--color-text)]/55">এখনো কোনো স্বাক্ষর যোগ করা হয়নি।</p>}
        </div>

        {form && (
          <div className="mt-4 rounded-xl border-2 border-dashed border-[var(--color-marigold)] bg-[var(--color-paper)] p-3">
            <p className="font-display text-sm font-bold text-[var(--color-ink)]">{form.id ? "স্বাক্ষর এডিট" : "নতুন স্বাক্ষর"}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Field label="স্বাক্ষরকারীর নাম">
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="যেমনঃ মুসফিকুল আলম" />
              </Field>
              <Field label="পদবি / পরিচয় (Designation)">
                <input className="input" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="যেমনঃ সভাপতি, অগ্রদূত" />
              </Field>
              <Field label={form.id ? "নতুন স্বাক্ষরের PNG (না দিলে আগেরটাই থাকবে)" : "স্বাক্ষরের PNG ছবি"} hint="ছবি নিজে থেকে কেটে ছোট করা হয়। ব্যাকগ্রাউন্ড সাদা থাকলে PNG-তে স্বচ্ছ করে নিন (যেমন remove.bg)।">
                <input type="file" accept="image/png" className="input" onChange={(e) => pickFile(e.target.files?.[0])} />
              </Field>
              <div className="grid min-h-24 place-items-center rounded-lg bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
                {form.imageData || form.preview ? <img src={form.imageData || form.preview} alt="প্রিভিউ" className="max-h-24 max-w-full object-contain" /> : <span className="text-xs text-[var(--color-text)]/50">প্রিভিউ</span>}
              </div>
            </div>
            {form.imageData && form.hasBackground && <p className="mt-2 rounded-lg bg-[var(--color-marigold)]/20 px-3 py-2 text-xs font-semibold text-[var(--color-marigold-dark)]">⚠ ছবিটির ব্যাকগ্রাউন্ড স্বচ্ছ মনে হচ্ছে না — সনদে সাদা/রঙিন বক্স দেখা যেতে পারে। স্বচ্ছ ব্যাকগ্রাউন্ডের PNG ব্যবহার করুন।</p>}
            {formErr && <p className="mt-2 rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm font-semibold text-[var(--color-redpen)]">{formErr}</p>}
            <div className="mt-3 flex justify-end gap-2">
              <Btn tone="ghost" onClick={() => setForm(null)}>বাতিল</Btn>
              <Btn tone="red" disabled={saving || !form.name.trim() || !form.designation.trim() || (!form.id && !form.imageData)} onClick={saveSig}>{saving ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
            </div>
          </div>
        )}
      </section>

      {/* ============ ২) কুইজ-ভিত্তিক সেটিংস ============ */}
      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
        <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">🏅 সনদ-সেটিংস (কুইজ অনুযায়ী)</h3>
        {quizzes.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-text)]/60">আগে একটি কুইজ তৈরি করুন।</p>
        ) : (
          <>
            <select className="input mt-2 !w-auto" value={quizId} onChange={(e) => { setQuizId(e.target.value); setMailNext(null); }}>
              {quizzes.map((q) => (
                <option key={q.id} value={q.id}>{q.title} — {fmtDateTime(q.startAt)}</option>
              ))}
            </select>

            {cfg && quiz && (
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="flex items-start gap-2 rounded-xl border-2 border-[var(--color-paper-line)] p-3 text-sm font-bold">
                    <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-greenpen)]" checked={cfg.certPublished} onChange={(e) => setCfg({ ...cfg, certPublished: e.target.checked })} />
                    <span>সনদ প্রকাশ করা হোক <span className="block text-xs font-normal text-[var(--color-text)]/65">টিক দিলে পরীক্ষায় অংশ নেওয়া (বাতিল হয়নি এমন) শিক্ষার্থীরা নিজের প্রোফাইল থেকে সনদ দেখতে ও PDF নামাতে পারবে।</span></span>
                  </label>
                  <label className="flex items-start gap-2 rounded-xl border-2 border-[var(--color-paper-line)] p-3 text-sm font-bold">
                    <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--color-ink)]" checked={cfg.certAuto} onChange={(e) => setCfg({ ...cfg, certAuto: e.target.checked })} />
                    <span>অটো: পরীক্ষা শেষ হলে নিজে থেকে প্রকাশ + ইমেইল <span className="block text-xs font-normal text-[var(--color-text)]/65">কুইজের সময় (প্রবেশ + পরীক্ষার সময়) পার হলে সনদ আপনা-আপনি প্রকাশ হবে এবং সবাইকে ‘সনদ প্রস্তুত’ ইমেইল যাবে (প্রতি ৫ মিনিটে চেক হয়)।</span></span>
                  </label>
                  <Field label="কত জন বিজয়ী সম্মাননা সনদ পাবে? (শীর্ষ ক্রমে)" hint="০ দিলে কেউ বিজয়ী সনদ পাবে না, শুধু অংশগ্রহণ সনদ থাকবে। বিজয়ীরা দুটো সনদই পায়।">
                    <input type="number" min="0" max="100" className="input !w-28" value={cfg.certWinners} onChange={(e) => setCfg({ ...cfg, certWinners: e.target.value })} />
                  </Field>
                </div>

                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">এই সনদে কার কার স্বাক্ষর থাকবে? (ক্রম = বাছাইয়ের ক্রম, বাম থেকে ডানে)</p>
                  <div className="mt-2 space-y-2">
                    {sigs.map((s) => {
                      const idx = cfg.certSigners.indexOf(s.id);
                      return (
                        <button key={s.id} type="button" onClick={() => toggleSigner(s.id)} className={`flex w-full items-center gap-3 rounded-xl border-2 p-2 text-left ${idx >= 0 ? "border-[var(--color-ink)] bg-[var(--color-ink)]/5" : "border-[var(--color-paper-line)]"}`}>
                          <span className={`grid h-7 w-7 flex-none place-items-center rounded-full text-sm font-bold ${idx >= 0 ? "bg-[var(--color-ink)] text-white" : "border-2 border-[var(--color-paper-line)]"}`}>{idx >= 0 ? bn(idx + 1) : ""}</span>
                          {s.imageData && <img src={s.imageData} alt="" className="h-9 w-16 flex-none object-contain" />}
                          <span className="min-w-0"><span className="block truncate font-display text-sm font-bold">{s.name}</span><span className="block truncate text-xs text-[var(--color-text)]/65">{s.designation}</span></span>
                        </button>
                      );
                    })}
                    {sigs.length === 0 && <p className="text-xs text-[var(--color-text)]/55">আগে ওপরে স্বাক্ষর যোগ করুন।</p>}
                  </div>
                </div>
              </div>
            )}

            {cfg && quiz && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Btn tone="red" disabled={saving} onClick={saveCfg}>{saving ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
                <Btn tone="ghost" onClick={() => setPreview({ payload: samplePayload("participation"), item: samplePayload("participation").items[0] })}>👁 নমুনা: অংশগ্রহণ সনদ</Btn>
                <Btn tone="ghost" onClick={() => setPreview({ payload: samplePayload("winner"), item: samplePayload("winner").items[0] })}>👁 নমুনা: সম্মাননা সনদ</Btn>
                <Btn tone="gold" disabled={busy === "mail" || !quiz.certPublished} onClick={sendMails} title={!quiz.certPublished ? "আগে ‘প্রকাশ’ টিক দিয়ে সংরক্ষণ করুন" : ""}>
                  {busy === "mail" ? "পাঠানো হচ্ছে…" : "✉ সনদের ইমেইল পাঠান"}
                </Btn>
                {mailNext !== null && busy !== "mail" && <Btn tone="gold" onClick={sendRest}>⏭ বাকিদের পাঠান</Btn>}
                {quiz.certMailedAt && <Badge tone="green">ইমেইল গেছে ✓ {fmtDateTime(quiz.certMailedAt)}</Badge>}
                <Badge tone={quiz.certPublished ? "green" : "gray"}>{quiz.certPublished ? "প্রকাশিত" : "অপ্রকাশিত"}</Badge>
              </div>
            )}
          </>
        )}
      </section>

      {/* ============ ৩) প্রাপক ============ */}
      {quiz && (
        <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">👥 প্রাপক ও ডাউনলোড</h3>
            <Btn tone="ink" disabled={!!busy || !rows?.length} onClick={() => bulk("participation")}>⬇ সব অংশগ্রহণ সনদ (PDF)</Btn>
            <Btn tone="red" disabled={!!busy || !winnersN} onClick={() => bulk("winner")}>⬇ বিজয়ীদের সনদ (PDF)</Btn>
            {progress && <span className="text-sm font-semibold text-[var(--color-bluepen)]">{progress}</span>}
          </div>
          <p className="mt-1 text-xs text-[var(--color-text)]/65">
            পরীক্ষা বাতিল হওয়া বা চলমান শিক্ষার্থী এখানে আসে না। প্রিভিউ/PDF-এ <b>সংরক্ষিত</b> স্বাক্ষর ও সেটিংস ব্যবহার হয় (বদলালে আগে ‘সংরক্ষণ করুন’)। {winnersN ? `বর্তমানে শীর্ষ ${bn(winnersN)} জন বিজয়ী।` : "বিজয়ীর সংখ্যা ০।"} বেশি সনদ হলে ফাইল ভাগ হয়ে ({bn(CHUNK)}টি করে) নামে।
          </p>

          {!rows ? (
            <Loader />
          ) : (
            <div className="mt-3 max-h-[60vh] overflow-auto rounded-xl border border-[var(--color-paper-line)]">
              <table className="bq-table w-full">
                <thead>
                  <tr>{["র‍্যাঙ্ক", "নাম", "শ্রেণি", "প্রতিষ্ঠান", "সনদ"].map((h) => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const win = winnersN > 0 && r.rank && r.rank <= winnersN;
                    return (
                      <tr key={r.id}>
                        <td className="font-extrabold">{r.rank ? bn(r.rank) : "—"} {win && "🏆"}</td>
                        <td className="font-semibold">{r.name}</td>
                        <td>{r.className}</td>
                        <td className="max-w-[14rem] truncate" title={r.institution}>{r.institution}</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            <Btn tone="ghost" disabled={!!busy} onClick={() => previewFor(r, "participation")}>👁 অংশগ্রহণ</Btn>
                            <Btn tone="ghost" disabled={!!busy} onClick={() => pdfFor(r, "participation")}>{busy === r.id + "participationpdf" ? "…" : "⬇ PDF"}</Btn>
                            {win && <Btn tone="red" disabled={!!busy} onClick={() => previewFor(r, "winner")}>👁 সম্মাননা</Btn>}
                            {win && <Btn tone="red" disabled={!!busy} onClick={() => pdfFor(r, "winner")}>{busy === r.id + "winnerpdf" ? "…" : "⬇ PDF"}</Btn>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && <tr><td colSpan={5} className="!py-8 text-center text-[var(--color-text)]/60">এখনো কেউ পরীক্ষা শেষ করেনি।</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {del && <Confirm text={`‘${del.name}’-এর স্বাক্ষর মুছে ফেলবেন? এটি সব কুইজের সনদ থেকেও বাদ যাবে।`} onYes={doDelete} onNo={() => setDel(null)} yesLabel="হ্যাঁ, মুছুন" />}
      {texts && (
        <section className="mt-6 rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">✍ সনদের লেখা সম্পাদনা</h3>
          <p className="mt-1 text-xs text-[var(--color-text)]/65">
            সনদে ছাপা লেখাগুলো এখান থেকে বদলান। অনুচ্ছেদে <b>{"{name} {class} {institution} {quiz} {rank}"}</b> লিখলে সংশ্লিষ্ট তথ্য বসে যাবে; <b>**এভাবে**</b> দুই তারার মাঝের লেখা মোটা ও রঙিন হবে। প্রিভিউ দিয়ে দেখে নিন।
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              ["orgName", "প্রতিষ্ঠানের নাম (লোগোর নিচে)"],
              ["titleParticipation", "শিরোনাম — অংশগ্রহণ সনদ"],
              ["titleWinner", "শিরোনাম — সম্মাননা সনদ"],
              ["ribbon", "সবুজ ফিতার লেখা"],
              ["lead", "নামের আগের লাইন"],
            ].map(([k, label]) => (
              <label key={k} className="block">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">{label}</span>
                <input className="input !py-1.5" maxLength={200} value={texts[k] || ""} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} />
              </label>
            ))}
            {[["bodyParticipation", "অনুচ্ছেদ — অংশগ্রহণ সনদ"], ["bodyWinner", "অনুচ্ছেদ — সম্মাননা সনদ"]].map(([k, label]) => (
              <label key={k} className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">{label}</span>
                <textarea className="input" rows={3} maxLength={400} value={texts[k] || ""} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          <div className="mt-2"><Msg msg={textMsg} /></div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn tone="red" onClick={() => saveTexts(false)}>সংরক্ষণ করুন</Btn>
            <Btn tone="ghost" onClick={() => saveTexts(true)}>ডিফল্টে ফেরান</Btn>
            <Btn tone="ghost" disabled={!quiz || !cfg} onClick={() => setPreview({ payload: samplePayload("participation"), item: samplePayload("participation").items[0] })}>👁 প্রিভিউ: অংশগ্রহণ</Btn>
            <Btn tone="ghost" disabled={!quiz || !cfg} onClick={() => setPreview({ payload: samplePayload("winner"), item: samplePayload("winner").items[0] })}>👁 প্রিভিউ: সম্মাননা</Btn>
          </div>
        </section>
      )}

      {preview && <CertPreview payload={preview.payload} item={preview.item} onClose={() => setPreview(null)} />}
    </div>
  );
}
