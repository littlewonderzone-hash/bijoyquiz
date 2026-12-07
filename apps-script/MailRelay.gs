/**
 * বিজয় কুইজ-২০২৬ — ইমেইল রিলে (অতিরিক্ত Google অ্যাকাউন্টের জন্য)
 * ------------------------------------------------------------------
 * মূল অ্যাকাউন্টের দৈনিক ইমেইল সীমা (১০০টি) শেষ হয়ে গেলে মূল সিস্টেম এই রিলে-র মাধ্যমে
 * অন্য Google অ্যাকাউন্ট থেকে ইমেইল পাঠায়। প্রতিটি অতিরিক্ত Gmail অ্যাকাউন্টে আলাদা এই স্ক্রিপ্ট বসাতে হয়।
 *
 * ব্যবহারের নিয়ম (README_BN.md-তে ছবি-ছাড়া পুরো ধাপ আছে):
 *  1. অতিরিক্ত Gmail দিয়ে script.new খুলুন → এই কোড পেস্ট করুন।
 *  2. নিচের RELAY_SECRET-এ নিজের একটা গোপন কোড লিখুন (সব রিলেতে আলাদা বা একই — যেটা খুশি)।
 *  3. authorize ফাংশন একবার Run করে Allow দিন।
 *  4. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone।
 *  5. যে URL পাবেন সেটা + গোপন কোড অ্যাডমিন প্যানেলের ‘ইমেইল → ইমেইল অ্যাকাউন্ট (রিলে)’ অংশে যোগ করুন।
 */

const RELAY_SECRET = "এখানে-নিজের-গোপন-কোড-লিখুন";

function authorize() {
  // শুধু অনুমতি নেওয়ার জন্য একবার Run করুন
  Logger.log("আজ আর পাঠানো যাবে: " + MailApp.getRemainingDailyQuota());
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return out_({ ok: true, message: "বিজয় কুইজ ইমেইল রিলে চালু আছে ✓" });
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, code: "BAD", message: "ভুল অনুরোধ" });
  }
  if (!b.secret || b.secret !== RELAY_SECRET) return out_({ ok: false, code: "AUTH", message: "গোপন কোড মেলেনি" });

  if (b.action === "quota") return out_({ ok: true, remaining: MailApp.getRemainingDailyQuota() });

  if (b.action === "send") {
    if (MailApp.getRemainingDailyQuota() <= 0) return out_({ ok: false, code: "QUOTA", remaining: 0 });
    try {
      const opts = { to: String(b.to), subject: String(b.subject || ""), htmlBody: String(b.html || ""), name: String(b.name || "বিজয় কুইজ-২০২৬") };
      if (b.replyTo) opts.replyTo = String(b.replyTo);
      MailApp.sendEmail(opts);
      return out_({ ok: true, remaining: MailApp.getRemainingDailyQuota() });
    } catch (err) {
      const m = String(err);
      if (/too many times|limit|quota|exceeded/i.test(m)) return out_({ ok: false, code: "QUOTA", remaining: 0 });
      return out_({ ok: false, code: "MAIL", message: m });
    }
  }
  return out_({ ok: false, code: "BAD", message: "অজানা action" });
}
