// IlmPath shared feature helpers — certificate, hand-note, paid courses, study tools.
// Course schema (courses-data.js): {subject, slug, title, teacher, channel,
//   lessons:[{id,title}], source,
//   paid: bool, price: BDT (0 = free), category: 'academic' | 'income' | ..., notePdf: 'notes/x.pdf', lessons[].note: [points],
//   unlockCodeHash: optional SHA-256 hex of the owner-issued unlock code,
//   unlockCode: optional plain code (convenience lock only, not security)}
(function () {
  'use strict';
  function bn(n) {
    var num = Number(n);
    if (n == null || n === '' || !isFinite(num)) return '০'; // never render "null"/"NaN" in the UI
    var neg = num < 0, parts = String(Math.abs(num)).split('.'), int = parts[0];
    if (int.length > 3) { // Bangladeshi grouping: ১,০০,০০০ (last 3, then pairs)
      var tail = int.slice(-3), head = int.slice(0, -3), groups = [];
      while (head.length > 2) { groups.unshift(head.slice(-2)); head = head.slice(0, -2); }
      if (head) groups.unshift(head);
      int = groups.join(',') + ',' + tail;
    }
    var out = (neg ? '-' : '') + int + (parts[1] ? '.' + parts[1] : '');
    return out.replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; });
  }
  function isPlainObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function lsGet(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function lsSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }

  function subjectOf(course) {
    course = isPlainObj(course) ? course : {};
    var subj = course.subject || '';
    var s = (Array.isArray(window.ILMPATH_SUBJECTS) ? window.ILMPATH_SUBJECTS : [])
      .find(function (x) { return x && x.slug === subj; });
    if (s) return s;
    var names = { income: 'ইনকাম ও স্কিল', skill: 'স্কিল', general: 'সাধারণ' };
    return { slug: subj, name: names[subj] || subj || 'সাধারণ', icon: '🎓' };
  }
  function isPaid(course) { return isPlainObj(course) && (!!course.paid || Number(course.price || 0) > 0); }
  function categoryOf(course) {
    if (!isPlainObj(course)) return 'academic';
    if (course.category) return String(course.category);
    return (course.subject === 'income' || course.subject === 'skill') ? 'income' : 'academic';
  }
  function categoryLabel(course) {
    var c = categoryOf(course);
    return c === 'income' ? 'ইনকাম ও স্কিল' : c === 'academic' ? 'একাডেমিক' : c;
  }
  function progress(course) {
    course = isPlainObj(course) ? course : {};
    var total = Array.isArray(course.lessons) ? course.lessons.length : 0;
    var st = course.slug ? lsGet('ilmpath-progress-' + course.slug, {}) : {};
    if (!isPlainObj(st)) st = {}; // corrupted/legacy storage must not crash the page
    var doneMap = isPlainObj(st.done) ? st.done : {};
    // Count only real lesson indexes: stale keys (lessons removed since) must not push pct past 100.
    var done = Object.keys(doneMap).filter(function (k) {
      var i = Number(k); return doneMap[k] && Number.isInteger(i) && i >= 0 && i < total;
    }).length;
    var last = Math.floor(Number(st.last) || 0);
    last = Math.min(Math.max(last, 0), Math.max(total - 1, 0));
    return { done: done, total: total, pct: total ? Math.min(100, Math.round(done / total * 100)) : 0, last: last, doneMap: doneMap };
  }
  function unlocked(course) {
    if (!isPlainObj(course) || !course.slug) return !isPaid(course);
    if (!isPaid(course)) return true;
    var v = lsGet('ilmpath-unlocked-' + course.slug, null);
    if (v) return true;
    try { return localStorage.getItem('ilmpath-unlocked-' + course.slug) === '1'; } catch (e) { return false; }
  }
  function sha256Hex(text) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }).catch(function () { return ''; });
  }
  // Returns Promise<boolean>. Stores the accepted code on this device only.
  function tryUnlock(course, code) {
    code = String(code || '').trim();
    if (!code || !isPlainObj(course) || !course.slug) return Promise.resolve(false);
    function accept() { try { localStorage.setItem('ilmpath-unlocked-' + course.slug, '1'); } catch (e) {} return true; }
    if (course.unlockCodeHash) {
      return sha256Hex(code).then(function (h) { return h && h === String(course.unlockCodeHash).toLowerCase() ? accept() : false; });
    }
    if (course.unlockCode) return Promise.resolve(code === String(course.unlockCode) ? accept() : false);
    return Promise.resolve(false);
  }
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function activityDays() {
    var days = lsGet('ilmpath-activity-days', []);
    return Array.isArray(days) ? days.filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }) : [];
  }
  function touchActivity() {
    var days = activityDays();
    var t = todayKey();
    if (days.indexOf(t) < 0) { days.push(t); days.sort(); lsSet('ilmpath-activity-days', days.slice(-366)); }
  }
  function streak() {
    var days = activityDays();
    if (!days.length) return 0;
    var set = {}; days.forEach(function (d) { set[d] = 1; });
    var cur = new Date(), n = 0;
    if (!set[todayKey(cur)]) cur.setDate(cur.getDate() - 1); // আজ না হলেও গতকাল পর্যন্ত ধারা চলতে পারে
    while (set[todayKey(cur)]) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }
  function practiceStats() { var ps = lsGet('ilmpath-practice-stats', {}); return isPlainObj(ps) ? ps : {}; }
  function totals() {
    var lessons = 0, done = 0, coursesDone = 0, started = 0;
    (Array.isArray(window.ILMPATH_COURSES) ? window.ILMPATH_COURSES : []).forEach(function (c) {
      var p = progress(c); lessons += p.total; done += p.done;
      if (p.done > 0) started++;
      if (p.total && p.done >= p.total) coursesDone++;
    });
    var ps = practiceStats(), answered = 0, correct = 0;
    Object.keys(ps).forEach(function (k) {
      var e = isPlainObj(ps[k]) ? ps[k] : {};
      answered += Math.max(0, Number(e.answered) || 0); correct += Math.max(0, Number(e.correct) || 0);
    });
    var st = streak();
    return { lessons: lessons, done: done, coursesDone: coursesDone, started: started,
      answered: answered, correct: correct, streak: st,
      points: done * 10 + correct * 2 + st * 5 + coursesDone * 50 };
  }
  // Shared Bangla labels so every page words free/premium, lesson count and duration the same way.
  function priceLabel(course) {
    if (!isPaid(course)) return 'ফ্রি';
    var price = Number(course.price || 0);
    return price > 0 ? 'Premium ' + bn(price) + '৳' : 'Premium'; // never "Premium ০৳"
  }
  function lessonLabel(courseOrCount) {
    var n = isPlainObj(courseOrCount)
      ? (Array.isArray(courseOrCount.lessons) ? courseOrCount.lessons.length : 0)
      : Math.max(0, Math.floor(Number(courseOrCount) || 0));
    return bn(n) + 'টি ক্লাস';
  }
  function durationLabel(minutes) {
    var m = Math.round(Number(minutes));
    if (!isFinite(m) || m <= 0) return '';
    if (m < 60) return bn(m) + ' মিনিট';
    var h = Math.floor(m / 60), r = m % 60;
    return bn(h) + ' ঘণ্টা' + (r ? ' ' + bn(r) + ' মিনিট' : '');
  }
  window.Ilm = { bn: bn, esc: esc, priceLabel: priceLabel, lessonLabel: lessonLabel, durationLabel: durationLabel, lsGet: lsGet, lsSet: lsSet, subjectOf: subjectOf,
    isPaid: isPaid, categoryOf: categoryOf, categoryLabel: categoryLabel, progress: progress,
    unlocked: unlocked, tryUnlock: tryUnlock, sha256Hex: sha256Hex,
    touchActivity: touchActivity, streak: streak, practiceStats: practiceStats, totals: totals,
    PAY: { bkash: '01576471920', nagad: '01330166146', telegram: 'https://t.me/SMDigitalMarketBot' } };
})();
