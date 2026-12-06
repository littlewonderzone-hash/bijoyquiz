// এই ফাইলে একটাই কাজ: আমাদের Google Apps Script API-তে রিকোয়েস্ট পাঠানো।
// .env ফাইলে (বা Netlify-র Environment variable-এ) VITE_API_URL সেট করতে হবে (Apps Script Web App-এর URL)।

const API_URL = import.meta.env.VITE_API_URL || "";

async function parseJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    // Apps Script ডিপ্লয়/অনুমতির সমস্যা হলে JSON-এর বদলে HTML পেইজ আসে
    throw new Error("সার্ভার থেকে সঠিক উত্তর আসেনি (Apps Script ডিপ্লয়মেন্ট/অনুমতি দেখুন)।");
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callApi(action, payload = {}, { method = "POST" } = {}) {
  if (!API_URL) {
    throw new Error("API URL সেট করা নেই। VITE_API_URL বসান (README_BN.md দেখুন)।");
  }

  if (method === "GET") {
    const params = new URLSearchParams({ action, ...payload });
    // GET নিরাপদ, তাই অস্থায়ী নেটওয়ার্ক/কোল্ড-স্টার্ট সমস্যায় আরও ১ বার চেষ্টা করা হয়
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`${API_URL}?${params.toString()}`);
        return await parseJson(res);
      } catch (err) {
        lastErr = err;
        await sleep(800);
      }
    }
    throw lastErr;
  }

  // Apps Script doPost simple-CORS ট্রিক: text/plain দিয়ে পাঠাতে হয়,
  // নাহলে ব্রাউজার preflight (OPTIONS) পাঠাবে যা Apps Script সাপোর্ট করে না।
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });
  return parseJson(res);
}

export const api = {
  // ---- পাবলিক ----
  getSettings: () => callApi("getSettings", {}, { method: "GET" }),
  register: (data) => callApi("register", data),
  checkStatus: (phone, email) => callApi("checkStatus", { phone, email }),
  submitContact: (data) => callApi("submitContact", data),

  // ---- শিক্ষার্থী ----
  studentLogin: (email, password) => callApi("studentLogin", { email, password }),
  studentMe: (token) => callApi("studentMe", { token }),
  quizInfo: (token, quizId) => callApi("quizInfo", { token, quizId }),
  startQuiz: (token, quizId) => callApi("startQuiz", { token, quizId }),
  syncQuiz: (payload) => callApi("syncQuiz", payload),
  submitQuiz: (payload) => callApi("submitQuiz", payload),

  // ---- অ্যাডমিন ----
  adminLogin: (username, password) => callApi("adminLogin", { username, password }),
  adminChangePassword: (token, oldPassword, newPassword) =>
    callApi("adminChangePassword", { token, oldPassword, newPassword }),
  adminListAdmins: (token) => callApi("adminListAdmins", { token }),
  adminAddAdmin: (token, username, password) => callApi("adminAddAdmin", { token, username, password }),
  adminDeleteAdmin: (token, username) => callApi("adminDeleteAdmin", { token, username }),
  adminOverview: (token) => callApi("adminOverview", { token }),
  adminListRegistrations: (token) => callApi("adminListRegistrations", { token }),
  adminUpdateRegistrationStatus: (token, id, status, note) =>
    callApi("adminUpdateRegistrationStatus", { token, id, status, note }),
  adminUpdateSettings: (token, settings) => callApi("adminUpdateSettings", { token, ...settings }),
  adminAddNotice: (token, message) => callApi("adminAddNotice", { token, message }),
  adminListNotices: (token) => callApi("adminListNotices", { token }),
  adminDeleteNotice: (token, id) => callApi("adminDeleteNotice", { token, id }),
  adminListContacts: (token) => callApi("adminListContacts", { token }),
  adminMarkContactDone: (token, id, status) => callApi("adminMarkContactDone", { token, id, status }),

  adminListQuestions: (token) => callApi("adminListQuestions", { token }),
  adminSaveQuestion: (token, q) => callApi("adminSaveQuestion", { token, ...q }),
  adminDeleteQuestion: (token, id) => callApi("adminDeleteQuestion", { token, id }),
  adminToggleQuestion: (token, id, active) => callApi("adminToggleQuestion", { token, id, active }),
  adminImportQuestions: (token, items) => callApi("adminImportQuestions", { token, items }),

  adminListQuizzes: (token) => callApi("adminListQuizzes", { token }),
  adminSaveQuiz: (token, quiz) => callApi("adminSaveQuiz", { token, ...quiz }),
  adminDeleteQuiz: (token, id) => callApi("adminDeleteQuiz", { token, id }),
  adminSendQuizEmails: (token, id) => callApi("adminSendQuizEmails", { token, id }),

  adminSendBulkEmail: (token, payload) => callApi("adminSendBulkEmail", { token, ...payload }),

  adminMonitor: (token, quizId) => callApi("adminMonitor", { token, quizId }),
  adminAttemptDetail: (token, attemptId) => callApi("adminAttemptDetail", { token, attemptId }),
  adminCancelAttempt: (token, attemptId, reason) => callApi("adminCancelAttempt", { token, attemptId, reason }),
  adminResetAttempt: (token, attemptId) => callApi("adminResetAttempt", { token, attemptId }),
  adminQuizResults: (token, quizId) => callApi("adminQuizResults", { token, quizId }),
};
