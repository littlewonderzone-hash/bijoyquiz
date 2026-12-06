import { useEffect } from "react";

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[var(--color-text)]/60">{hint}</span>}
    </label>
  );
}

export function Badge({ children, tone = "gray" }) {
  const tones = {
    gray: "bg-[var(--color-text)]/10 text-[var(--color-text)]/80",
    green: "bg-[var(--color-greenpen)]/15 text-[var(--color-greenpen)]",
    red: "bg-[var(--color-redpen)]/15 text-[var(--color-redpen)]",
    gold: "bg-[var(--color-marigold)]/25 text-[var(--color-marigold-dark)]",
    blue: "bg-[var(--color-bluepen)]/15 text-[var(--color-bluepen)]",
  };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${tones[tone]}`}>{children}</span>;
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/60 px-3 py-8" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`w-full ${wide ? "max-w-4xl" : "max-w-xl"} rounded-2xl border-4 border-[var(--color-marigold)] bg-[var(--color-paper)] p-5 shadow-2xl`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="bq-serif text-xl font-black text-[var(--color-ink)]">{title}</h3>
          <button onClick={onClose} className="h-8 w-8 rounded-lg bg-[var(--color-ink)] font-bold text-white" aria-label="বন্ধ করুন">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Btn({ children, tone = "ink", className = "", ...rest }) {
  const tones = {
    ink: "bg-[var(--color-ink)] text-white",
    red: "bg-[var(--color-redpen)] text-white",
    gold: "bg-[var(--color-marigold)] text-[var(--color-ink-dark)]",
    ghost: "border-2 border-[var(--color-ink)] text-[var(--color-ink)] bg-white",
    green: "bg-[var(--color-greenpen)] text-white",
  };
  return (
    <button {...rest} className={`rounded-lg px-3.5 py-1.5 font-display text-sm font-bold transition hover:brightness-110 disabled:opacity-50 ${tones[tone]} ${className}`}>
      {children}
    </button>
  );
}

export function Msg({ msg }) {
  if (!msg) return null;
  const ok = msg.type === "ok";
  return (
    <p className={`rounded-lg px-3 py-2 text-sm font-medium ${ok ? "bg-[var(--color-greenpen)]/12 text-[var(--color-greenpen)]" : "bg-[var(--color-redpen)]/10 text-[var(--color-redpen)]"}`}>
      {msg.text}
    </p>
  );
}

/** ছোট বাংলা কনফার্ম মডাল (window.confirm-এর বদলে) */
export function Confirm({ text, onYes, onNo, yesLabel = "হ্যাঁ" }) {
  return (
    <Modal title="নিশ্চিত করুন" onClose={onNo}>
      <p className="text-sm">{text}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Btn tone="ghost" onClick={onNo}>না</Btn>
        <Btn tone="red" onClick={onYes}>{yesLabel}</Btn>
      </div>
    </Modal>
  );
}
