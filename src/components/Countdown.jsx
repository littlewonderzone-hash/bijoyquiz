import { useEffect, useState } from "react";
import { bn } from "../lib/format";

/** target (ms) পর্যন্ত কাউন্টডাউন। offset = সার্ভারের সময় − ব্রাউজারের সময় (ঘড়ির গরমিল ঠিক রাখতে)। */
export function useCountdown(targetMs, offset = 0) {
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (!targetMs) {
      setLeft(null);
      return;
    }
    const tick = () => {
      const diff = targetMs - (Date.now() + offset);
      if (diff <= 0) {
        setLeft({ expired: true, total: 0 });
        return;
      }
      setLeft({
        expired: false,
        total: diff,
        d: Math.floor(diff / 86400000),
        h: Math.floor((diff % 86400000) / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      });
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [targetMs, offset]);
  return left;
}

export default function Countdown({ targetMs, offset = 0, className = "" }) {
  const left = useCountdown(targetMs, offset);
  if (!left) return null;
  const cells = left.expired
    ? [["০", "দিন"], ["০০", "ঘণ্টা"], ["০০", "মিনিট"], ["০০", "সেকেন্ড"]]
    : [
        [bn(left.d), "দিন"],
        [bn(String(left.h).padStart(2, "0")), "ঘণ্টা"],
        [bn(String(left.m).padStart(2, "0")), "মিনিট"],
        [bn(String(left.s).padStart(2, "0")), "সেকেন্ড"],
      ];
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {cells.map(([v, l]) => (
        <div key={l} className="bq-cd-cell">
          <b>{v}</b>
          <small>{l}</small>
        </div>
      ))}
    </div>
  );
}
