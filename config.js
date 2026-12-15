// IlmPath ইলমপাথ — Phase 2 config (Clerk auth + Supabase backend)
// ---------------------------------------------------------------------------
// এই তিনটি মান খালি থাকা পর্যন্ত অ্যাকাউন্ট সিস্টেম চালু হবে না — সাইট তখন
// সত্যভাবে "অ্যাকাউন্ট সিস্টেম সেটআপ চলছে" দেখাবে (ভুয়া লগইন নয়)।
// Until these three values are filled in, auth stays off and the site shows
// an honest "account system is being set up" notice. No fake login.
//
// কোথা থেকে পাবে / where to get each value:
//
// 1) clerkPublishableKey  (pk_test_... বা pk_live_...)
//    Clerk Dashboard -> NEW application named "IlmPath" তৈরি করো
//    (SM DIGITAL-এর Clerk app ব্যবহার করবে না — IlmPath-এর আলাদা app)
//    -> API Keys -> Publishable key কপি করে এখানে বসাও।
//    এই key public — ব্রাউজারে থাকা নিরাপদ। Secret key (sk_...) কখনোই
//    এখানে বা কোনো frontend ফাইলে বসাবে না।
//
// 2) supabaseUrl          (https://xxxxxxxx.supabase.co)
// 3) supabaseAnonKey      (eyJ... দিয়ে শুরু হওয়া anon / publishable key)
//    Supabase Dashboard -> NEW project named "ilmpath" তৈরি করো
//    -> Project Settings -> API -> Project URL ও anon public key কপি করো।
//    তারপর supabase/schema.sql ফাইলটি SQL Editor-এ চালাও এবং
//    Authentication -> Third-Party Auth-এ Clerk যোগ করো।
//    service_role / secret key কখনোই এখানে বসাবে না — anon key-ই যথেষ্ট,
//    কারণ ডেটা সুরক্ষা দেয় schema.sql-এর Row Level Security (RLS)।
//
// Clerk-এ আরও লাগবে: JWT template, নাম ঠিক "supabase", claims:
//   { "aud": "authenticated", "role": "authenticated",
//     "sub": "{{user.id}}", "email": "{{user.primary_email_address}}" }
// ---------------------------------------------------------------------------
window.ILMPATH_CONFIG = {
  clerkPublishableKey: "pk_test_cmVuZXdpbmctbWFrby0xMjMxLmNsZXJrLmFjY291bnRzLmRldiQ",
  supabaseUrl: "https://yopzyutrnygvckswrdug.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvcHp5dXRybnlndmNrc3dyZHVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMjQ2MzQsImV4cCI6MjExMjkwMDYzNH0.dt1WKmHz0K-japibP4A2Hml8YJvAi-gI1lGPfePXaWM"
};

// তিনটি মানই ঠিকভাবে বসানো হয়েছে কিনা যাচাই করে।
// True only when all three values look like real keys/URL.
window.ILMPATH_CONFIG.isConfigured = function () {
  var c = window.ILMPATH_CONFIG;
  return (
    typeof c.clerkPublishableKey === "string" &&
    c.clerkPublishableKey.indexOf("pk_") === 0 &&
    typeof c.supabaseUrl === "string" &&
    c.supabaseUrl.indexOf("https://") === 0 &&
    c.supabaseUrl.indexOf(".supabase.co") > -1 &&
    typeof c.supabaseAnonKey === "string" &&
    c.supabaseAnonKey.length > 20
  );
};

// ছোট alias — auth.js ও login.html এটাই ব্যবহার করে।
window.isIlmPathConfigured = function () {
  return window.ILMPATH_CONFIG.isConfigured();
};
