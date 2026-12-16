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

  // ---- honest notice when auth is not configured (style.css .modal/.box) --
  function showSetupNotice() {
    var m = document.getElementById("ilmAuthModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "ilmAuthModal";
      m.className = "modal";
      m.innerHTML =
        '<div class="box"><h3>⚠️ লগইন এখন পাওয়া যাচ্ছে না</h3>' +
        "<p>লগইন এই মুহূর্তে পাওয়া যাচ্ছে না — একটু পরে আবার চেষ্টা করো। " +
        "ততদিন ফ্রি কোর্স, MCQ প্র্যাকটিস ও স্টাডি " +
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

  // ---- লগইন নোটিফিকেশন (মালিকের কাছে) -------------------------------------
  // কেউ লগইন করলে প্রতি session-এ একবার মালিকের private Google Form-এ
  // নাম/ইমেইল/সময় পাঠানো হয়; মালিকের চেক-ব্যবস্থা সেখান থেকে নোটিফিকেশন
  // দেয়। ব্যর্থ হলেও লগইন/সাইট কখনো আটকায় না। (privacy.html-এ উল্লেখ আছে)
  var LOGIN_NOTICE_URL =
    "https://docs.google.com/forms/d/e/1FAIpQLSeAvpUTOCe9HGywHvXRXoviwvd4Z4J5q82HTdTW2HwUYRqWng/formResponse";
  function sendLoginNotice() {
    try {
      var user = getUser();
      var session = clerk && clerk.session;
      if (!user || !session || !session.id) return;
      var flagKey = "ilmpath_login_notice_" + session.id;
      if (window.localStorage && localStorage.getItem(flagKey)) return;
      var email =
        user.primaryEmailAddress &&
        user.primaryEmailAddress.emailAddress;
      var body = new URLSearchParams();
      body.append("entry.78309435", email || "");
      body.append("entry.423960756", user.fullName || user.firstName || "");
      body.append("entry.596704124", user.id || "");
      body.append("entry.715165198", session.id);
      body.append("entry.1058004804", window.location.pathname);
      body.append("entry.1944949523", new Date().toISOString());
      fetch(LOGIN_NOTICE_URL, { method: "POST", mode: "no-cors", body: body })
        .then(function () {
          try { localStorage.setItem(flagKey, "1"); } catch (e) {}
        })
        .catch(function () { /* নোটিস ব্যর্থ হলেও সাইট চলবে */ });
    } catch (e) { /* কখনো লগইন আটকাবে না */ }
  }


  // ---- Study Partner invite — সাইটের সব পেজে গ্রহণ/বাতিল ব্যানার ----------
  // আগে invite শুধু study-room.html-এ দেখা যেত; প্রাপক অন্য পেজে থাকলে
  // invite তার কাছে পৌঁছাত না (মালিকের অভিযোগ 2026-12-16)। এখন লগইন
  // থাকলে প্রতি ১০ সেকেন্ডে নিজের pending invite (শেষ ১০ মিনিট) দেখা হয়
  // এবং উপরে ব্যানার আসে: [✅ গ্রহণ করো] [বাতিল]। study-room পেজে নিজের
  // invite UI আছে বলে সেখানে ব্যানার দেখানো হয় না। সাইট বন্ধ থাকলে
  // push notification ফ্রি ব্যবস্থায় সম্ভব নয় — সাইট খোলা থাকলেই আসবে।
  var inviteTimer = null;
  var inviteWatchUserId = null;
  var inviteBannerId = null;
  var vibratedInvites = {};
  function dismissedInvites() {
    try { return JSON.parse(sessionStorage.getItem("ilmpath_invite_dismissed") || "[]"); }
    catch (e) { return []; }
  }
  function dismissInvite(id) {
    try {
      var list = dismissedInvites();
      if (list.indexOf(id) === -1) list.push(id);
      sessionStorage.setItem("ilmpath_invite_dismissed", JSON.stringify(list.slice(-50)));
    } catch (e) {}
  }
  function hideInviteBanner() {
    var b = document.getElementById("ilmInviteBanner");
    if (b) b.remove();
    inviteBannerId = null;
  }
  function showInviteBanner(inv) {
    if (inviteBannerId === inv.id) return;
    hideInviteBanner();
    inviteBannerId = inv.id;
    var name = (inv.from_name && String(inv.from_name).trim()) || "একজন শিক্ষার্থী";
    var bar = document.createElement("div");
    bar.id = "ilmInviteBanner";
    bar.setAttribute("role", "alertdialog");
    bar.setAttribute("aria-label", "Study Partner invite");
    bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff;color:#123;border-bottom:2px solid #1a73e8;box-shadow:0 4px 18px rgba(0,0,0,.18);padding:12px 14px;font-family:inherit";
    var text = document.createElement("div");
    text.style.cssText = "font-size:15px;line-height:1.5;margin-bottom:10px";
    text.textContent = "👥 " + name + " তোমাকে Study Partner-এ invite করেছে — একসাথে পড়াশোনা, চ্যাট ও কল।";
    var row = document.createElement("div");
    row.style.cssText = "display:flex;gap:10px;flex-wrap:wrap";
    var accept = document.createElement("button");
    accept.type = "button";
    accept.textContent = "✅ গ্রহণ করো";
    accept.style.cssText = "background:#1a73e8;color:#fff;border:0;border-radius:10px;padding:11px 18px;font-size:15px;font-weight:700;cursor:pointer;min-height:44px";
    var decline = document.createElement("button");
    decline.type = "button";
    decline.textContent = "বাতিল";
    decline.style.cssText = "background:#fff;color:#b3261e;border:1px solid #b3261e;border-radius:10px;padding:11px 18px;font-size:15px;font-weight:700;cursor:pointer;min-height:44px";
    var msg = document.createElement("div");
    msg.style.cssText = "font-size:13px;color:#b3261e;margin-top:8px";
    function respond(status) {
      accept.disabled = true; decline.disabled = true;
      msg.textContent = status === "accepted" ? "যোগ দেওয়া হচ্ছে…" : "বাতিল করা হচ্ছে…";
      getSupabase().then(function (sb) {
        if (!sb) throw new Error("no client");
        return sb.from("study_invites").update({ status: status })
          .eq("id", inv.id).eq("status", "pending").select("id");
      }).then(function (res) {
        if (res.error) throw res.error;
        dismissInvite(inv.id);
        hideInviteBanner();
        if (status === "accepted") {
          window.location.href = "study-room.html?room=" +
            encodeURIComponent(inv.room_code) + "&autojoin=1";
        } else {
          checkInvites();
        }
      }).catch(function () {
        accept.disabled = false; decline.disabled = false;
        msg.textContent = "⚠️ উত্তর পাঠানো যায়নি — ইন্টারনেট দেখে আবার চেষ্টা করো।";
      });
    }
    accept.addEventListener("click", function () { respond("accepted"); });
    decline.addEventListener("click", function () { respond("declined"); });
    row.appendChild(accept); row.appendChild(decline);
    bar.appendChild(text); bar.appendChild(row); bar.appendChild(msg);
    document.body.appendChild(bar);
    if (!vibratedInvites[inv.id]) {
      vibratedInvites[inv.id] = true;
      try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}
    }
  }
  function checkInvites() {
    var user = getUser();
    if (!user) { hideInviteBanner(); return Promise.resolve(); }
    if (/study-room\.html$/.test(window.location.pathname)) return Promise.resolve();
    return getSupabase().then(function (sb) {
      if (!sb) return;
      var since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      return sb.from("study_invites")
        .select("id,from_id,from_name,room_code,created_at")
        .eq("to_id", user.id).eq("status", "pending")
        .gte("created_at", since)
        .order("created_at", { ascending: false }).limit(5)
        .then(function (res) {
          if (res.error) return;
          var dismissed = dismissedInvites();
          var fresh = (res.data || []).filter(function (inv) {
            return dismissed.indexOf(inv.id) === -1;
          });
          if (fresh.length) showInviteBanner(fresh[0]);
          else hideInviteBanner();
        });
    }).catch(function () { /* invite চেক ব্যর্থ হলেও সাইট চলবে */ });
  }
  function startInviteWatch() {
    var user = getUser();
    if (!user) {
      inviteWatchUserId = null;
      if (inviteTimer) { clearInterval(inviteTimer); inviteTimer = null; }
      hideInviteBanner();
      return;
    }
    if (inviteWatchUserId === user.id && inviteTimer) return;
    inviteWatchUserId = user.id;
    ensureProfile().catch(function () {});
    checkInvites();
    if (inviteTimer) clearInterval(inviteTimer);
    inviteTimer = setInterval(checkInvites, 10000);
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
            sendLoginNotice();
            startInviteWatch();
          }
          // পেজ লোডের পরে লগইন হলেও নোটিস যাবে (session প্রতি একবার)।
          if (clerk && clerk.addListener) {
            clerk.addListener(function () { sendLoginNotice(); startInviteWatch(); });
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
    showSetupNotice: showSetupNotice,
    checkInvites: checkInvites
  };

  // Key বসানো থাকলে পেজ লোডেই Clerk তৈরি রাখা হয় (modal দ্রুত খুলবে);
  // key না থাকলে কিছুই লোড হয় না, কোনো নোটিসও জোর করে দেখানো হয় না।
  if (isConfigured()) {
    document.addEventListener("DOMContentLoaded", function () {
      init().catch(function () {});
    });
  }
})();
