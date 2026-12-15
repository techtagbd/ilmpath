// IlmPath shared feature helpers — certificate, hand-note, paid courses, study tools.
// Course schema (courses-data.js): {subject, slug, title, teacher, channel,
//   lessons:[{id,title}], source,
//   paid: bool, price: BDT (0 = free), category: 'academic' | 'income' | ..., notePdf: 'notes/x.pdf', lessons[].note: [points],
//   unlockCodeHash: optional SHA-256 hex of the owner-issued unlock code,
//   unlockCode: optional plain code (convenience lock only, not security)}
(function () {
  'use strict';
  function bn(n) { return String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }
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
    var s = (window.ILMPATH_SUBJECTS || []).find(function (x) { return x.slug === course.subject; });
    if (s) return s;
    var names = { income: 'ইনকাম ও স্কিল', skill: 'স্কিল', general: 'সাধারণ' };
    return { slug: course.subject, name: names[course.subject] || course.subject, icon: '🎓' };
  }
  function isPaid(course) { return !!course.paid || Number(course.price || 0) > 0; }
  function categoryOf(course) {
    if (course.category) return course.category;
    return (course.subject === 'income' || course.subject === 'skill') ? 'income' : 'academic';
  }
  function categoryLabel(course) {
    var c = categoryOf(course);
    return c === 'income' ? 'ইনকাম ও স্কিল' : c === 'academic' ? 'একাডেমিক' : c;
  }
  function progress(course) {
    var st = lsGet('ilmpath-progress-' + course.slug, {});
    var doneMap = st.done || {};
    var done = Object.keys(doneMap).filter(function (k) { return doneMap[k]; }).length;
    var total = (course.lessons || []).length;
    return { done: done, total: total, pct: total ? Math.round(done / total * 100) : 0, last: st.last || 0, doneMap: doneMap };
  }
  function unlocked(course) {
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
    if (!code) return Promise.resolve(false);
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
  function touchActivity() {
    var days = lsGet('ilmpath-activity-days', []);
    var t = todayKey();
    if (days.indexOf(t) < 0) { days.push(t); days.sort(); lsSet('ilmpath-activity-days', days.slice(-366)); }
  }
  function streak() {
    var days = lsGet('ilmpath-activity-days', []);
    if (!days.length) return 0;
    var set = {}; days.forEach(function (d) { set[d] = 1; });
    var cur = new Date(), n = 0;
    if (!set[todayKey(cur)]) cur.setDate(cur.getDate() - 1); // আজ না হলেও গতকাল পর্যন্ত ধারা চলতে পারে
    while (set[todayKey(cur)]) { n++; cur.setDate(cur.getDate() - 1); }
    return n;
  }
  function practiceStats() { return lsGet('ilmpath-practice-stats', {}); }
  function totals() {
    var lessons = 0, done = 0, coursesDone = 0, started = 0;
    (window.ILMPATH_COURSES || []).forEach(function (c) {
      var p = progress(c); lessons += p.total; done += p.done;
      if (p.done > 0) started++;
      if (p.total && p.done >= p.total) coursesDone++;
    });
    var ps = practiceStats(), answered = 0, correct = 0;
    Object.keys(ps).forEach(function (k) { answered += ps[k].answered || 0; correct += ps[k].correct || 0; });
    return { lessons: lessons, done: done, coursesDone: coursesDone, started: started,
      answered: answered, correct: correct, streak: streak(),
      points: done * 10 + correct * 2 + streak() * 5 + coursesDone * 50 };
  }
  window.Ilm = { bn: bn, esc: esc, lsGet: lsGet, lsSet: lsSet, subjectOf: subjectOf,
    isPaid: isPaid, categoryOf: categoryOf, categoryLabel: categoryLabel, progress: progress,
    unlocked: unlocked, tryUnlock: tryUnlock, sha256Hex: sha256Hex,
    touchActivity: touchActivity, streak: streak, practiceStats: practiceStats, totals: totals,
    PAY: { bkash: '01567471920', nagad: '01330166146', telegram: 'https://t.me/museaihelper_bot' } };
})();
