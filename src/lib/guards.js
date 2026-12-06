// পরীক্ষার সময় নিরাপত্তা-পাহারা: কপি/পেস্ট/রাইট-ক্লিক বন্ধ, ট্যাব বদল, স্ক্রিনশট-চেষ্টা, ডেভটুল শনাক্ত।
//
// সৎ কথা: ওয়েব ব্রাউজার কোনোভাবেই স্ক্রিনশট *আটকাতে* বা সব ক্ষেত্রে *শনাক্ত* করতে পারে না।
// এখানে যা করা হয়: PrintScreen / Win+Shift+S / Cmd+Shift+3-4-5 কিবোর্ড-শর্টকাট ধরা, উইন্ডো ফোকাস
// হারালে প্রশ্ন ঝাপসা করা, প্রিন্ট বন্ধ করা, এবং স্ক্রিনজুড়ে ওয়াটারমার্ক (ফাঁস হলে কে ফাঁস করেছে বোঝা যায়)।
// ফোনে (Android/iPhone) বাটন চেপে নেওয়া স্ক্রিনশট ওয়েব থেকে শনাক্ত করা সম্ভব নয়।

export function requestFs() {
  const el = document.documentElement;
  const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (!fn) return null;
  try {
    return Promise.resolve(fn.call(el)).catch(() => {});
  } catch {
    return null;
  }
}

export function fsSupported() {
  const el = document.documentElement;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen);
}

export function isFs() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

export function exitFs() {
  try {
    const fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (fn && isFs()) fn.call(document);
  } catch {
    /* ignore */
  }
}

const isTouch = () => "ontouchstart" in window || navigator.maxTouchPoints > 0;

/** পাহারা চালু করে; ফেরত দেওয়া ফাংশন কল করলে সব বন্ধ হয়।
 *  onEvent(type, detail) — type: tab | shot | fsexit | devtools | copy | rightclick | keyblock
 *  onFocus(bool) — উইন্ডো ফোকাসে আছে কি না
 *  onDevtools(bool) — ডেভটুল খোলা মনে হচ্ছে কি না */
export function installGuards({ onEvent, onFocus, onDevtools }) {
  const last = {};
  const fire = (type, detail, gap = 1000) => {
    const now = Date.now();
    if (last[type] && now - last[type] < gap) return;
    last[type] = now;
    onEvent(type, detail);
  };

  const stop = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const onContext = (e) => {
    stop(e);
    fire("rightclick", "", 500);
  };
  const onCopy = (e) => {
    stop(e);
    fire("copy", e.type, 500);
  };
  const onSelect = (e) => e.preventDefault();

  const clearClipboard = () => {
    try {
      navigator.clipboard?.writeText("");
    } catch {
      /* ignore */
    }
  };

  const onKeyDown = (e) => {
    const k = (e.key || "").toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (k === "printscreen") {
      clearClipboard();
      fire("shot", "PrintScreen");
      return;
    }
    // Windows: Win+Shift+S (Snipping Tool)
    if (e.metaKey && e.shiftKey && k === "s") {
      fire("shot", "Win+Shift+S");
      return;
    }
    // Mac: Cmd+Shift+3/4/5
    if (e.metaKey && e.shiftKey && ["3", "4", "5", "#", "$", "%"].includes(e.key)) {
      fire("shot", "Cmd+Shift+" + e.key);
      stop(e);
      return;
    }
    if (
      k === "f12" ||
      (ctrl && e.shiftKey && ["i", "j", "c", "k"].includes(k)) ||
      (ctrl && ["u", "s", "p", "a", "c", "x", "v", "f", "g"].includes(k))
    ) {
      stop(e);
      if (k === "p") fire("shot", "Print");
      else fire("keyblock", (ctrl ? "Ctrl+" : "") + (e.shiftKey ? "Shift+" : "") + e.key, 700);
    }
  };
  const onKeyUp = (e) => {
    if ((e.key || "").toLowerCase() === "printscreen") {
      clearClipboard();
      fire("shot", "PrintScreen");
    }
  };

  const onVisibility = () => {
    if (document.hidden) {
      onFocus?.(false);
      fire("tab", "hidden");
    } else onFocus?.(document.hasFocus());
  };
  const onBlur = () => {
    onFocus?.(false);
    fire("tab", "blur");
  };
  const onFocusEv = () => onFocus?.(true);
  const onBeforePrint = () => fire("shot", "Print");
  const onBeforeUnload = (e) => {
    e.preventDefault();
    e.returnValue = "";
  };

  // পেছনে যাওয়ার বাটন আটকানো
  history.pushState({ bq: 1 }, "", location.href);
  const onPop = () => history.pushState({ bq: 1 }, "", location.href);

  let devOpen = false;
  const devTimer = setInterval(() => {
    if (isTouch()) return;
    const wDiff = window.outerWidth - window.innerWidth;
    const hDiff = window.outerHeight - window.innerHeight;
    const open = wDiff > 170 || hDiff > 220;
    if (open !== devOpen) {
      devOpen = open;
      onDevtools?.(open);
      if (open) fire("devtools", "", 3000);
    }
  }, 1200);

  document.addEventListener("contextmenu", onContext, true);
  document.addEventListener("copy", onCopy, true);
  document.addEventListener("cut", onCopy, true);
  document.addEventListener("paste", onCopy, true);
  document.addEventListener("selectstart", onSelect, true);
  document.addEventListener("dragstart", onSelect, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocusEv);
  window.addEventListener("beforeprint", onBeforePrint);
  window.addEventListener("beforeunload", onBeforeUnload);
  window.addEventListener("popstate", onPop);
  document.body.classList.add("bq-exam-active");

  return () => {
    clearInterval(devTimer);
    document.removeEventListener("contextmenu", onContext, true);
    document.removeEventListener("copy", onCopy, true);
    document.removeEventListener("cut", onCopy, true);
    document.removeEventListener("paste", onCopy, true);
    document.removeEventListener("selectstart", onSelect, true);
    document.removeEventListener("dragstart", onSelect, true);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("keyup", onKeyUp, true);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("focus", onFocusEv);
    window.removeEventListener("beforeprint", onBeforePrint);
    window.removeEventListener("beforeunload", onBeforeUnload);
    window.removeEventListener("popstate", onPop);
    document.body.classList.remove("bq-exam-active");
  };
}
