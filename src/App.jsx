import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { TopBar, Footer } from "./components/Chrome";
import Home from "./pages/Home";
import Register from "./pages/Register";
import CheckStatus from "./pages/CheckStatus";
import StudentLogin from "./pages/StudentLogin";
import VerifyCertificate from "./pages/VerifyCertificate";
import ForgotPassword from "./pages/ForgotPassword";
import StudentPortal from "./pages/StudentPortal";
import Contact from "./pages/Contact";
import QuizExam from "./pages/QuizExam";
import FloatingContact from "./components/FloatingContact";
import Loader from "./components/Loader";

// অ্যাডমিন প্যানেল ভারী — শুধু অ্যাডমিন ঢুকলে লোড হয়, তাই শিক্ষার্থীদের সাইট হালকা থাকে
const AdminLogin = lazy(() => import("./pages/admin/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));

function PublicLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col font-body">
      <TopBar />
      <main className="flex-1">{children}</main>
      <Footer />
      {localStorage.getItem("bijoyq_student_token") && <FloatingContact />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PublicLayout><Home /></PublicLayout>} />
        <Route path="/register" element={<PublicLayout><Register /></PublicLayout>} />
        <Route path="/status" element={<PublicLayout><CheckStatus /></PublicLayout>} />
        <Route path="/contact" element={<PublicLayout><Contact /></PublicLayout>} />
        <Route path="/student/login" element={<PublicLayout><StudentLogin /></PublicLayout>} />
        <Route path="/verify" element={<PublicLayout><VerifyCertificate /></PublicLayout>} />
        <Route path="/student/forgot" element={<PublicLayout><ForgotPassword /></PublicLayout>} />
        <Route path="/student" element={<StudentPortal />} />

        {/* পরীক্ষার পেজ ইচ্ছাকৃতভাবে সাইট হেডার/ফুটার ছাড়া — ফুলস্ক্রিন এক্সাম মোডের জন্য */}
        <Route path="/quiz/:quizId" element={<QuizExam />} />

        {/* অ্যাডমিন প্যানেল — মূল সাইটের সাথে কোনো লিংক/নেভিগেশন নেই */}
        <Route path="/system-3212/admin-panel/login" element={<Suspense fallback={<Loader full />}><AdminLogin /></Suspense>} />
        <Route path="/system-3212/admin-panel" element={<Suspense fallback={<Loader full />}><AdminDashboard /></Suspense>} />
      </Routes>
    </BrowserRouter>
  );
}
