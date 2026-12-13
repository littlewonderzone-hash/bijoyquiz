import { Link } from "react-router-dom";

export function TopBar() {
  return (
    <header className="sticky top-0 z-40 border-b-4 border-[var(--color-redpen)] bg-[var(--color-ink)]/97 text-[var(--color-paper)] backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2.5">
        <Link to="/" className="flex items-center gap-2.5">
          <img
            src="/images/agrodut-logo.png"
            alt="অগ্রদূত"
            className="h-10 w-10 rounded-full border-2 border-[var(--color-marigold)] bg-[var(--color-paper)] object-cover"
          />
          <span className="leading-tight">
            <span className="block font-display text-lg font-extrabold text-[var(--color-paper)]">বিজয় কুইজ-২০২৬</span>
            <span className="block text-[0.68rem] font-medium text-[var(--color-marigold)]">অগ্রদূত-এর আয়োজনে</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2 text-sm font-medium sm:gap-3">
          <Link
            to="/status"
            className="hidden rounded-full border-2 border-[var(--color-marigold)] px-3 py-1 font-display text-xs font-bold text-[var(--color-marigold)] transition hover:bg-[var(--color-marigold)] hover:text-[var(--color-ink-dark)] sm:inline-block sm:text-sm"
          >
            নিবন্ধন স্ট্যাটাস
          </Link>
          <Link
            to="/register"
            className="rounded-full bg-[var(--color-redpen)] px-3 py-1.5 font-display text-xs font-bold text-white shadow-sm transition hover:brightness-110 sm:px-4 sm:text-sm"
          >
            নিবন্ধন
          </Link>
          <Link
            to={localStorage.getItem("bijoyq_student_token") ? "/student" : "/student/login"}
            className="rounded-full bg-[var(--color-marigold)] px-3 py-1.5 font-display text-xs font-bold text-[var(--color-ink-dark)] shadow-sm transition hover:brightness-110 sm:px-4 sm:text-sm"
          >
            লগইন
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16">
      <div className="bq-divider" />
      <div className="bg-[var(--color-ink-dark)] py-7 text-center text-sm text-[var(--color-paper)]/80">
        <img src="/images/agrodut-logo.png" alt="অগ্রদূত" className="mx-auto mb-2 h-10 w-10 rounded-full border border-[var(--color-marigold)] bg-[var(--color-paper)] object-cover" />
        <p className="font-display font-bold text-[var(--color-paper)]">বিজয় কুইজ-২০২৬</p>
        <p className="mt-1 text-xs">মহান বিজয় দিবস উপলক্ষে অগ্রদূত-এর আয়োজন</p>
        <div className="mt-3 flex justify-center gap-4 text-sm">
          <Link to="/contact" className="font-semibold text-[var(--color-marigold)] hover:underline">যোগাযোগ</Link>
          <Link to="/status" className="font-semibold text-[var(--color-marigold)] hover:underline">নিবন্ধন স্ট্যাটাস</Link>
          <Link to="/verify" className="font-semibold text-[var(--color-marigold)] hover:underline">সনদ যাচাই</Link>
        </div>
        <p className="mt-3 text-xs opacity-70">© ২০২৬ অগ্রদূত। সর্বস্বত্ব সংরক্ষিত।</p>
      </div>
    </footer>
  );
}
