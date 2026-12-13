import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { csvText, downloadCsv } from "../../lib/printPdf";
import { Badge, Btn, Modal, Msg } from "./ui";
import Loader from "../../components/Loader";

const ST = {
  pending: ["পেন্ডিং", "gold"],
  confirmed: ["কনফার্মড", "green"],
  rejected: ["রিজেক্টেড", "red"],
};

export default function RegistrationsTab({ call }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await call((t) => api.adminListRegistrations(t));
    if (res.ok) setRows(res.data);
    else setMsg({ type: "err", text: res.message });
  }, [call]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: 0, pending: 0, confirmed: 0, rejected: 0 };
    (rows || []).forEach((r) => {
      c.all++;
      c[r.status] = (c[r.status] || 0) + 1;
    });
    return c;
  }, [rows]);

  const stats = useMemo(() => {
    const by = (key) => {
      const m = {};
      (rows || []).forEach((r) => { const k = r[key] || "—"; m[k] = (m[k] || 0) + 1; });
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    };
    const day = (iso) => new Date(new Date(iso).getTime() + 6 * 3600000).toISOString().slice(0, 10);
    const today = day(new Date().toISOString());
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000 + 6 * 3600000).toISOString().slice(0, 10);
      days.push([d, (rows || []).filter((r) => day(r.createdAt) === d).length]);
    }
    return { byClass: by("className"), byDiv: by("division"), days, today: (rows || []).filter((r) => day(r.createdAt) === today).length };
  }, [rows]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows || [])
      .filter((r) => filter === "all" || r.status === filter)
      .filter((r) => !s || [r.name, r.phone, r.email, r.institution, r.transactionId, r.bkashSender].join(" ").toLowerCase().includes(s))
      .slice()
      .reverse();
  }, [rows, q, filter]);

  async function setStatus(r, status, noteText = "") {
    setBusy(r.id);
    setMsg(null);
    const res = await call((t) => api.adminUpdateRegistrationStatus(t, r.id, status, noteText));
    setBusy("");
    if (res.ok) {
      setRows((old) => old.map((x) => (x.id === r.id ? { ...x, status, note: noteText } : x)));
      if (status === "confirmed") setMsg({ type: "ok", text: `${r.name}-এর নিবন্ধন কনফার্ম হয়েছে — ইমেইল পাঠানো হয়েছে।` });
    } else setMsg({ type: "err", text: res.message || "আপডেট হয়নি।" });
  }

  function exportCsv() {
    downloadCsv("registrations.csv", [
      ["নাম", "শ্রেণি", "প্রতিষ্ঠান", "বিভাগ", "মোবাইল", "ইমেইল", "বিকাশ নম্বর", "TrxID", "স্ট্যাটাস", "তারিখ"],
      ...(rows || []).map((r) => [r.name, r.className, r.institution, r.division, csvText(r.phone), r.email, csvText(r.bkashSender), r.transactionId, ST[r.status]?.[0] || r.status, r.createdAt]),
    ]);
  }

  if (!rows && !msg) return <Loader />;

  return (
    <div>
      {rows && rows.length > 0 && (
        <div className="mb-4 grid gap-3 lg:grid-cols-3">
          {[["শ্রেণি অনুযায়ী", stats.byClass], ["বিভাগ অনুযায়ী", stats.byDiv]].map(([title, list]) => (
            <div key={title} className="rounded-xl border-2 border-[var(--color-ink)]/20 bg-white p-3">
              <p className="font-display text-sm font-bold text-[var(--color-ink)]">{title}</p>
              <div className="mt-1.5 max-h-36 space-y-1 overflow-auto pr-1">
                {list.map(([k, n]) => (
                  <div key={k} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0 truncate font-semibold">{k}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-paper-line)]"><div className="h-full bg-[var(--color-ink)]" style={{ width: `${(n / list[0][1]) * 100}%` }} /></div>
                    <b className="w-8 text-right">{bn(n)}</b>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className="rounded-xl border-2 border-[var(--color-ink)]/20 bg-white p-3">
            <p className="font-display text-sm font-bold text-[var(--color-ink)]">শেষ ৭ দিনের নিবন্ধন <span className="font-normal text-[var(--color-text)]/60">(আজ {bn(stats.today)})</span></p>
            <div className="mt-2 flex h-24 items-end gap-1.5">
              {stats.days.map(([d, n]) => (
                <div key={d} className="flex flex-1 flex-col items-center justify-end gap-0.5">
                  <b className="text-[0.65rem]">{bn(n)}</b>
                  <div className="w-full rounded-t bg-[var(--color-redpen)]" style={{ height: `${Math.max(4, (n / Math.max(1, ...stats.days.map((x) => x[1]))) * 64)}px` }} />
                  <span className="text-[0.6rem] text-[var(--color-text)]/60">{bn(d.slice(8))}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {[["all", "সব"], ["pending", "পেন্ডিং"], ["confirmed", "কনফার্মড"], ["rejected", "রিজেক্টেড"]].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border-2 px-3 py-1 font-display text-sm font-bold ${filter === k ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-white" : "border-[var(--color-ink)]/30 bg-white text-[var(--color-ink)]"}`}>
            {l} ({bn(counts[k] || 0)})
          </button>
        ))}
        <input className="input !w-56 !py-1.5" placeholder="খুঁজুন: নাম/মোবাইল/TrxID…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn tone="ghost" onClick={load}>↻ রিফ্রেশ</Btn>
        <Btn tone="gold" onClick={exportCsv}>⬇ CSV</Btn>
      </div>
      <div className="mt-3"><Msg msg={msg} /></div>

      <div className="mt-3 max-h-[70vh] overflow-auto rounded-xl border border-[var(--color-paper-line)] bg-white">
        <table className="bq-table w-full">
          <thead>
            <tr>
              {["নাম", "শ্রেণি", "প্রতিষ্ঠান", "মোবাইল", "ইমেইল", "বিকাশ নম্বর", "TrxID", "স্ট্যাটাস", "সময়", "কাজ"].map((h) => <th key={h}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{r.name}</td>
                <td>{r.className}</td>
                <td className="max-w-[12rem] truncate" title={r.institution}>{r.institution}</td>
                <td>{r.phone}</td>
                <td>{r.email}</td>
                <td>{r.bkashSender}</td>
                <td>
                  {r.transactionId} {r.duplicateTrx && <Badge tone="red">⚠ একই TrxID</Badge>}
                </td>
                <td><Badge tone={ST[r.status]?.[1]}>{ST[r.status]?.[0] || r.status}</Badge></td>
                <td>{fmtDateTime(r.createdAt)}</td>
                <td>
                  <div className="flex gap-1.5">
                    {r.status !== "confirmed" && <Btn tone="green" disabled={busy === r.id} onClick={() => setStatus(r, "confirmed")}>কনফার্ম</Btn>}
                    {r.status !== "rejected" && <Btn tone="red" disabled={busy === r.id} onClick={() => { setRejecting(r); setNote(""); }}>রিজেক্ট</Btn>}
                    {r.status !== "pending" && <Btn tone="ghost" disabled={busy === r.id} onClick={() => setStatus(r, "pending")}>পেন্ডিং</Btn>}
                  </div>
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={10} className="!py-8 text-center text-[var(--color-text)]/60">কোনো নিবন্ধন পাওয়া যায়নি।</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {rejecting && (
        <Modal title={`${rejecting.name} — রিজেক্ট`} onClose={() => setRejecting(null)}>
          <p className="text-sm">রিজেক্টের কারণ লিখুন (শিক্ষার্থী স্ট্যাটাস পেইজে দেখতে পাবে):</p>
          <textarea className="input mt-2" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমনঃ ট্রানজেকশন আইডি মেলেনি" />
          <div className="mt-3 flex justify-end gap-2">
            <Btn tone="ghost" onClick={() => setRejecting(null)}>বাতিল</Btn>
            <Btn tone="red" onClick={() => { setStatus(rejecting, "rejected", note); setRejecting(null); }}>রিজেক্ট করুন</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
