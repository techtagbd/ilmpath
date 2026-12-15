// IlmPath ইলমপাথ — Phase 2 auth (Clerk) + Supabase client helper
// ---------------------------------------------------------------------------
// ব্যবহার / usage (config.js আগে লোড করতে হবে):
//   <script src="config.js"></script>
//   <script src="auth.js"></script>
//   IlmAuth.init()            -> Promise<{configured, user}>
//   IlmAuth.signIn()          -> Clerk লগইন modal (setup না থাকলে সৎ নোটিস)
//   IlmAuth.signUp()          -> Clerk রেজিস্টার modal
//   IlmAuth.signOut()
//   IlmAuth.getUser()         -> Clerk user object বা null
//   IlmAuth.getToken()        -> Supabase-এর জন্য JWT (template: "supabase")
//   IlmAuth.getSupabase()     -> Promise<Supabase client> (RLS-সুরক্ষিত)
//   IlmAuth.ensureProfile()   -> profiles টেবিলে নিজের row তৈরি (প্রথমবার)
//
// config.js-এ key না থাকলে কোনো CDN script লোড হয় না, কোনো ভুয়া লগইনও
// হয় না — শুধু "অ্যাকাউন্ট সিস্টেম সেটআপ চলছে" নোটিস দেখায়।
// With no keys in config.js nothing is loaded and no fake login happens;
// the user only sees an honest "account system is being set up" notice.
// ---------------------------------------------------------------------------
(function () {
  "use strict";

  var config = window.ILMPATH_CONFIG || {};
  var clerk = null;          // loaded Clerk instance
  var initPromise = null;    // guards double init
  var supabaseClient = null; // cached Supabase client

  function isConfigured() {
    return typeof window.isIlmPathConfigured === "function"
      ? window.isIlmPathConfigured()
      : false;
  }

  // ---- honest beta notice (reuses style.css .modal/.box) ------------------
  function showSetupNotice() {
    var m = document.getElementById("ilmAuthModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "ilmAuthModal";
      m.className = "modal";
      m.innerHTML =
        '<div class="box"><h3>🚧 অ্যাকাউন্ট সিস্টেম সেটআপ চলছে</h3>' +
        "<p>লগইন ও রেজিস্ট্রেশন এখনো চালু হয়নি — সেটআপ শেষ হলেই এখানে " +
        "আসল অ্যাকাউন্ট খোলা যাবে। ততদিন কোর্স, MCQ প্র্যাকটিস ও স্টাডি " +
        "রুটিন ফ্রিতে ব্যবহার করা যাচ্ছে।</p>" +
        '<button class="btn" id="ilmAuthClose">ঠিক আছে</button></div>';
      document.body.appendChild(m);
      m.addEventListener("click", function (e) {
        if (e.target === m) m.classList.remove("open");
      });
      document
        .getElementById("ilmAuthClose")
        .addEventListener("click", function () {
          m.classList.remove("open");
        });
    }
    m.classList.add("open");
  }

  // ---- tiny script loader ---------------------------------------------------
  function loadScript(src, attrs) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.crossOrigin = "anonymous";
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          s.setAttribute(k, attrs[k]);
        });
      }
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("load failed: " + src)); };
      document.head.appendChild(s);
    });
  }

  // Clerk publishable key-এর ভেতরে Frontend API host লুকানো থাকে
  // (pk_test_<base64(host + "$")>)। সেখান থেকে CDN ঠিকানা বানানো হয় —
  // Clerk-এর নিজের host থেকে @clerk/ui + @clerk/clerk-js লোড করাই
  // অফিসিয়াল vanilla-JS পদ্ধতি (শুধু clerk-js লোড করলে sign-in modal
  // আসে না, @clerk/ui-ও লাগে)।
  function clerkFrontendApiHost(publishableKey) {
    try {
      var encoded = publishableKey.replace(/^pk_(test|live)_/, "");
      var decoded = window.atob(encoded);
      return decoded.replace(/\$$/, "");
    } catch (e) {
      return "";
    }
  }

  function loadClerk() {
    var key = config.clerkPublishableKey;
    var host = clerkFrontendApiHost(key);
    var uiSrc, jsSrc;
    if (host) {
      uiSrc = "https://" + host + "/npm/@clerk/ui@1/dist/ui.browser.js";
      jsSrc = "https://" + host + "/npm/@clerk/clerk-js@5/dist/clerk.browser.js";
    } else {
      // Fallback CDN (একই npm প্যাকেজের mirror)
      uiSrc = "https://cdn.jsdelivr.net/npm/@clerk/ui@1/dist/ui.browser.js";
      jsSrc = "https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js";
    }
    // @clerk/ui আগে, তারপর clerk-js — এই ক্রমটাই Clerk চায়।
    return loadScript(uiSrc)
      .catch(function () { /* UI ছাড়াও চেষ্টা চলবে, নিচে যাচাই হবে */ })
      .then(function () {
        return loadScript(jsSrc, { "data-clerk-publishable-key": key });
      })
      .then(function () {
        // clerk.browser.js কখনো instance, কখনো constructor দেয় —
        // দুটোই সামলানো হয়েছে।
        var C = window.Clerk;
        if (!C) throw new Error("Clerk failed to load");
        clerk = typeof C === "function" && !C.load ? new C(key) : C;
        var opts = {};
        if (window.__internal_ClerkUICtor) {
          opts.ui = { ClerkUI: window.__internal_ClerkUICtor };
        }
        return clerk.load(opts);
      })
      .then(function () { return clerk; });
  }

  // ---- public API -----------------------------------------------------------
  function init() {
    if (!isConfigured()) {
      return Promise.resolve({ configured: false, user: null });
    }
    if (!initPromise) {
      initPromise = loadClerk()
        .then(function () {
          var user = getUser();
          if (user) {
            // প্রথম লগইনে profiles row তৈরি; ব্যর্থ হলেও সাইট চলবে।
            ensureProfile().catch(function () {});
          }
          return { configured: true, user: user };
        })
        .catch(function (err) {
          initPromise = null; // পরে আবার চেষ্টা করা যাবে
          throw err;
        });
    }
    return initPromise;
  }

  function getUser() {
    return clerk && clerk.user ? clerk.user : null;
  }

  function signIn() {
    if (!isConfigured()) { showSetupNotice(); return Promise.resolve(false); }
    return init().then(function () {
      if (clerk.openSignIn) clerk.openSignIn({});
      else if (clerk.redirectToSignIn) clerk.redirectToSignIn();
      return true;
    });
  }

  function signUp() {
    if (!isConfigured()) { showSetupNotice(); return Promise.resolve(false); }
    return init().then(function () {
      if (clerk.openSignUp) clerk.openSignUp({});
      else if (clerk.redirectToSignUp) clerk.redirectToSignUp();
      return true;
    });
  }

  function signOut() {
    if (!isConfigured() || !clerk) return Promise.resolve(false);
    return clerk.signOut().then(function () { return true; });
  }

  // Supabase RLS-এর জন্য Clerk JWT। Clerk Dashboard-এ "supabase" নামের
  // JWT template থাকতেই হবে (aud/role = "authenticated", sub = user id)।
  function getToken(opts) {
    var template = (opts && opts.template) || "supabase";
    if (!clerk || !clerk.session) return Promise.resolve(null);
    return clerk.session.getToken({ template: template });
  }

  // Supabase client — প্রতিটি request-এ Clerk token যায় accessToken
  // callback দিয়ে; লগইন না থাকলে token null, তখন শুধু public
  // (published) ডেটা পড়া যায়। anon key public, RLS-ই আসল সুরক্ষা।
  function getSupabase() {
    if (!isConfigured()) return Promise.resolve(null);
    if (supabaseClient) return Promise.resolve(supabaseClient);
    return init()
      .then(function () {
        if (window.supabase && window.supabase.createClient) return;
        return loadScript(
          "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"
        );
      })
      .then(function () {
        supabaseClient = window.supabase.createClient(
          config.supabaseUrl,
          config.supabaseAnonKey,
          {
            accessToken: function () {
              return getToken({ template: "supabase" });
            }
          }
        );
        return supabaseClient;
      });
  }

  // profiles টেবিলে নিজের row (id = Clerk user id)। ignoreDuplicates:
  // আগের row থাকলে role সহ কিছুই overwrite হবে না — role বদলানো
  // শুধু owner/admin-এর কাজ (RLS-ও student-কে role বদলাতে দেয় না)।
  function ensureProfile() {
    var user = getUser();
    if (!user) return Promise.resolve(null);
    return getSupabase().then(function (sb) {
      if (!sb) return null;
      var email =
        user.primaryEmailAddress &&
        user.primaryEmailAddress.emailAddress;
      return sb
        .from("profiles")
        .upsert(
          {
            id: user.id,
            email: email || null,
            name: user.fullName || user.firstName || null,
            class_year: 2027
          },
          { onConflict: "id", ignoreDuplicates: true }
        )
        .then(function (res) {
          if (res.error) throw res.error;
          return res.data;
        });
    });
  }

  // লগইন অবস্থা বদলালে callback (Clerk listener থাকলে)।
  function onAuthChange(callback) {
    if (!isConfigured()) return;
    init()
      .then(function () {
        if (clerk && clerk.addListener) {
          clerk.addListener(function () { callback(getUser()); });
        }
      })
      .catch(function () {});
  }

  window.IlmAuth = {
    isConfigured: isConfigured,
    init: init,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    getUser: getUser,
    getToken: getToken,
    getSupabase: getSupabase,
    ensureProfile: ensureProfile,
    onAuthChange: onAuthChange,
    showSetupNotice: showSetupNotice
  };

  // Key বসানো থাকলে পেজ লোডেই Clerk তৈরি রাখা হয় (modal দ্রুত খুলবে);
  // key না থাকলে কিছুই লোড হয় না, কোনো নোটিসও জোর করে দেখানো হয় না।
  if (isConfigured()) {
    document.addEventListener("DOMContentLoaded", function () {
      init().catch(function () {});
    });
  }
})();
