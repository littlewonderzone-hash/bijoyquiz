import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { Badge, Btn, Field, Msg } from "./ui";
import Loader from "../../components/Loader";

export default function SettingsTab({ call }) {
  const [s, setS] = useState(null);
  const [overview, setOverview] = useState(null);
  const [notices, setNotices] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [newNotice, setNewNotice] = useState("");
  const [msg, setMsg] = useState(null);
  const [pw, setPw] = useState({ old: "", next: "" });
  const [pwMsg, setPwMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [admins, setAdmins] = useState([]);
  const [na, setNa] = useState({ username: "", password: "" });
  const [adMsg, setAdMsg] = useState(null);
  const [showNa, setShowNa] = useState(true);
  const [audit, setAudit] = useState(null);
  const [bk, setBk] = useState(null); // { busy, msg }

  const load = useCallback(async () => {
    const [a, b, c, d, e] = await Promise.all([
      call((t) => api.getSettings().then((r) => r)),
      call((t) => api.adminListNotices(t)),
      call((t) => api.adminListContacts(t)),
      call((t) => api.adminOverview(t)),
      call((t) => api.adminListAdmins(t)),
    ]);
    if (e.ok) setAdmins(e.data);
    call((t) => api.adminAuditLog(t)).then((r) => r.ok && setAudit(r.data));
    if (a.ok) setS({ regFee: a.data.regFee, bkashNumber: a.data.bkashNumber, siteUrl: a.data.siteUrl || "", maintenanceMode: !!a.data.maintenanceMode, syncSeconds: a.data.syncSeconds || 5 });
    if (b.ok) setNotices(b.data);
    if (c.ok) setContacts(c.data);
    if (d.ok) setOverview(d.data);
  }, [call]);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);
    setMsg(null);
    const res = await call((t) => api.adminUpdateSettings(t, { ...s, maintenanceMode: s.maintenanceMode ? "TRUE" : "FALSE" }));
    setSaving(false);
    setMsg(res.ok ? { type: "ok", text: "সেটিংস সংরক্ষিত হয়েছে।" } : { type: "err", text: res.message });
  }

  async function addNotice() {
    if (!newNotice.trim()) return;
    const res = await call((t) => api.adminAddNotice(t, newNotice.trim()));
    if (res.ok) {
      setNewNotice("");
      load();
    }
  }

  async function backupNow() {
    setBk({ busy: true });
    const res = await call((t) => api.adminBackupNow(t));
    setBk(res.ok ? { msg: { type: "ok", text: `ব্যাকআপ তৈরি হয়েছে: ${res.data.name} (Google Drive → ‘Bijoy Quiz Backups’ ফোল্ডার; শেষ ১০টি রাখা হয়)।` }, url: res.data.url } : { msg: { type: "err", text: res.message } });
  }

  async function addAdmin() {
    setAdMsg(null);
    const res = await call((t) => api.adminAddAdmin(t, na.username, na.password));
    if (res.ok) {
      const done = na;
      setAdMsg({ type: "ok", text: `নতুন অ্যাডমিন যোগ হয়েছে — ইউজারনেম: ${done.username} · পাসওয়ার্ড: ${done.password} (এখনই নোট করে নিন, পরে আর দেখা যাবে না)` });
      setNa({ username: "", password: "" });
      load();
    } else setAdMsg({ type: "err", text: res.message });
  }

  async function removeAdmin(username) {
    setAdMsg(null);
    const res = await call((t) => api.adminDeleteAdmin(t, username));
    if (res.ok) load();
    else setAdMsg({ type: "err", text: res.message });
  }

  async function changePw() {
    setPwMsg(null);
    if (pw.next.length < 6) return setPwMsg({ type: "err", text: "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।" });
    const res = await call((t) => api.adminChangePassword(t, pw.old, pw.next));
    if (res.ok) {
      setPw({ old: "", next: "" });
      setPwMsg({ type: "ok", text: "পাসওয়ার্ড বদলানো হয়েছে।" });
    } else setPwMsg({ type: "err", text: res.message });
  }

  if (!s) return <Loader />;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
        <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">সাইট সেটিংস</h3>
        <div className="mt-3 space-y-3">
          <Field label="নিবন্ধন ফি (টাকা)">
            <input type="number" className="input" value={s.regFee} onChange={(e) => setS({ ...s, regFee: e.target.value })} />
          </Field>
          <Field label="বিকাশ নম্বর (যেখানে টাকা আসবে)">
            <input className="input" value={s.bkashNumber} onChange={(e) => setS({ ...s, bkashNumber: e.target.value })} />
          </Field>
          <Field label="সাইটের লিংক" hint="ইমেইলে ‘লগইন’ বাটনের লিংক হিসেবে যায়। যেমনঃ https://bijoy-quiz.netlify.app">
            <input className="input" value={s.siteUrl} onChange={(e) => setS({ ...s, siteUrl: e.target.value })} />
          </Field>
          <Field label="পরীক্ষার সিঙ্ক ব্যবধান (সেকেন্ড)" hint="কত সেকেন্ড পর পর শিক্ষার্থীর তথ্য অ্যাডমিনের কাছে আসবে। ডিফল্ট ৫। অনেক পরীক্ষার্থী হলে ৮–১০ দিলে Google Sheet-এর উপর চাপ কমে।">
            <input type="number" min="2" className="input" value={s.syncSeconds} onChange={(e) => setS({ ...s, syncSeconds: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" className="h-4 w-4 accent-[var(--color-redpen)]" checked={s.maintenanceMode} onChange={(e) => setS({ ...s, maintenanceMode: e.target.checked })} />
            রক্ষণাবেক্ষণ মোড (হোমে লাল ব্যানার)
          </label>
          <Msg msg={msg} />
          <Btn tone="red" disabled={saving} onClick={save}>{saving ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
        </div>

        {overview && (
          <div className="mt-5 rounded-xl bg-[var(--color-paper)] p-3 text-sm">
            <p className="font-display font-bold text-[var(--color-ink)]">সারসংক্ষেপ</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone="blue">মোট নিবন্ধন {bn(overview.registrations.total)}</Badge>
              <Badge tone="green">কনফার্মড {bn(overview.registrations.confirmed)}</Badge>
              <Badge tone="gold">পেন্ডিং {bn(overview.registrations.pending)}</Badge>
              <Badge tone="red">রিজেক্টেড {bn(overview.registrations.rejected)}</Badge>
              <Badge tone="gray">সক্রিয় প্রশ্ন {bn(overview.activeQuestions)}</Badge>
              <Badge tone="gray">আজ আরও ইমেইল পাঠানো যাবে: {bn(overview.mailQuota)}টি</Badge>
            </div>
          </div>
        )}
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">নোটিশ (স্টুডেন্ট পোর্টালে দেখাবে)</h3>
          <div className="mt-2 flex gap-2">
            <input className="input" value={newNotice} onChange={(e) => setNewNotice(e.target.value)} placeholder="নোটিশ লিখুন…" />
            <Btn tone="red" onClick={addNotice}>যোগ</Btn>
          </div>
          <ul className="mt-3 space-y-1.5">
            {notices.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-2 rounded-lg bg-[var(--color-paper)] px-3 py-2 text-sm">
                <span>{n.message}</span>
                <button
                  className="text-xs font-bold text-[var(--color-redpen)]"
                  onClick={async () => {
                    await call((t) => api.adminDeleteNotice(t, n.id));
                    load();
                  }}
                >
                  মুছুন
                </button>
              </li>
            ))}
            {notices.length === 0 && <li className="text-sm text-[var(--color-text)]/55">কোনো নোটিশ নেই।</li>}
          </ul>
        </section>

        <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">যোগাযোগের মেসেজ</h3>
          <ul className="mt-2 max-h-56 space-y-1.5 overflow-auto">
            {contacts.slice().reverse().map((c) => (
              <li key={c.id} className="rounded-lg bg-[var(--color-paper)] px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{c.email} {c.phone && `· ${c.phone}`}</span>
                  <button
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${c.status === "done" ? "bg-[var(--color-greenpen)]/15 text-[var(--color-greenpen)]" : "bg-[var(--color-marigold)]/25 text-[var(--color-marigold-dark)]"}`}
                    onClick={async () => {
                      await call((t) => api.adminMarkContactDone(t, c.id, c.status === "done" ? "new" : "done"));
                      load();
                    }}
                  >
                    {c.status === "done" ? "সমাধান ✓" : "নতুন"}
                  </button>
                </div>
                <p className="mt-0.5">{c.message}</p>
                <p className="mt-0.5 text-xs text-[var(--color-text)]/50">{fmtDateTime(c.createdAt)}</p>
              </li>
            ))}
            {contacts.length === 0 && <li className="text-sm text-[var(--color-text)]/55">কোনো মেসেজ নেই।</li>}
          </ul>
        </section>

        <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">অ্যাডমিন ব্যবস্থাপনা</h3>
          <ul className="mt-2 space-y-1.5">
            {admins.map((a) => (
              <li key={a.username} className="flex items-center justify-between rounded-lg bg-[var(--color-paper)] px-3 py-2 text-sm">
                <span className="font-semibold">{a.username} {a.me && <Badge tone="green">আপনি</Badge>}</span>
                {!a.me && (
                  <button className="text-xs font-bold text-[var(--color-redpen)]" onClick={() => removeAdmin(a.username)}>মুছুন</button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input className="input" placeholder="নতুন ইউজারনেম" value={na.username} onChange={(e) => setNa({ ...na, username: e.target.value })} />
            <input className="input" type={showNa ? "text" : "password"} placeholder="পাসওয়ার্ড (৬+ অক্ষর)" value={na.password} onChange={(e) => setNa({ ...na, password: e.target.value })} autoComplete="off" />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-3 text-xs font-bold">
            <button type="button" className="text-[var(--color-bluepen)]" onClick={() => setShowNa(!showNa)}>{showNa ? "🙈 পাসওয়ার্ড লুকান" : "👁 পাসওয়ার্ড দেখুন"}</button>
            <button type="button" className="text-[var(--color-bluepen)]" onClick={() => { setNa({ ...na, password: Array.from(crypto.getRandomValues(new Uint32Array(10))).map((n) => "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 55]).join("") }); setShowNa(true); }}>🎲 র‍্যান্ডম পাসওয়ার্ড বানান</button>
          </div>
          <div className="mt-2"><Msg msg={adMsg} /></div>
          <Btn tone="ink" className="mt-2" onClick={addAdmin}>+ অ্যাডমিন যোগ করুন</Btn>
        </section>

        <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">অ্যাডমিন পাসওয়ার্ড বদলান</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <input className="input" type="password" placeholder="বর্তমান পাসওয়ার্ড" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} />
            <input className="input" type="password" placeholder="নতুন পাসওয়ার্ড (৬+ অক্ষর)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </div>
          <div className="mt-2"><Msg msg={pwMsg} /></div>
          <Btn tone="ink" className="mt-2" onClick={changePw}>পাসওয়ার্ড বদলান</Btn>
        </section>
      </div>

      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">💾 ডেটা ব্যাকআপ</h3>
          <Btn tone="gold" disabled={bk?.busy} onClick={backupNow}>{bk?.busy ? "ব্যাকআপ হচ্ছে…" : "এখনই ব্যাকআপ নিন"}</Btn>
        </div>
        <p className="mt-1 text-xs text-[var(--color-text)]/65">প্রতি রাত ৩টায় পুরো Google Sheet-এর একটা কপি নিজে নিজেই Drive-এ জমা হয় (শেষ ১০টি থাকে)। বড় কোনো কাজের আগে হাতেও নিতে পারেন।</p>
        {bk?.msg && (
          <div className="mt-2">
            <Msg msg={bk.msg} />
            {bk.url && <a href={bk.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs font-bold text-[var(--color-bluepen)] underline">ব্যাকআপ ফাইল খুলুন</a>}
          </div>
        )}
      </section>

      <section className="rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4 lg:col-span-2">
        <h3 className="bq-serif text-lg font-black text-[var(--color-ink)]">🧾 অডিট লগ (কোন অ্যাডমিন কী করেছেন — শেষ ১৫০টি)</h3>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-[var(--color-paper-line)]">
          <table className="bq-table w-full">
            <thead><tr><th>সময়</th><th>অ্যাডমিন</th><th>কাজ</th><th>বিস্তারিত</th></tr></thead>
            <tbody>
              {(audit || []).map((a, i) => (
                <tr key={i}>
                  <td>{fmtDateTime(a.time)}</td>
                  <td className="font-semibold">{a.admin}</td>
                  <td>{a.action}</td>
                  <td className="max-w-[26rem] truncate" title={a.detail}>{a.detail}</td>
                </tr>
              ))}
              {audit && audit.length === 0 && <tr><td colSpan={4} className="!py-6 text-center text-[var(--color-text)]/55">এখনো কিছু নেই।</td></tr>}
              {!audit && <tr><td colSpan={4} className="!py-6 text-center text-[var(--color-text)]/55">লোড হচ্ছে…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
