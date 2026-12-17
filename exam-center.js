// IlmPath Exam Center v2 — modes, timed exam, random order, negative marking,
// instant result, review, wrong-answer analysis. Question bank: question-bank.js
// Pure logic functions are exported for Node tests (module.exports guard).
(function () {
  'use strict';

  // ---------- pure logic ----------
  function seededRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function dateSeed(d) {
    d = d || new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }
  // Build an exam paper: pick questions, shuffle question order and option order.
  // Returns [{id,subject,topic,question,options,answer,explanation}] with answer remapped.
  function buildPaper(bank, opts) {
    var rng = seededRng(opts.seed);
    var pool = bank.filter(function (q) {
      return (!opts.subject || q.subject === opts.subject) &&
        (!opts.chapter || (q.chapter || q.topic || 'সাধারণ') === opts.chapter) &&
        (!opts.difficulty || q.difficulty === opts.difficulty);
    });
    var picked;
    if (opts.balanced && !opts.subject) {
      // round-robin across subjects so a model test covers every subject
      var bySub = {};
      pool.forEach(function (q) { (bySub[q.subject] = bySub[q.subject] || []).push(q); });
      Object.keys(bySub).forEach(function (s) { bySub[s] = shuffle(bySub[s], rng); });
      picked = [];
      var subs = Object.keys(bySub), round = 0;
      while (picked.length < Math.min(opts.count, pool.length)) {
        var added = false;
        for (var i = 0; i < subs.length && picked.length < opts.count; i++) {
          if (bySub[subs[i]][round]) { picked.push(bySub[subs[i]][round]); added = true; }
        }
        if (!added) break;
        round++;
      }
      picked = shuffle(picked, rng);
    } else {
      picked = shuffle(pool, rng).slice(0, Math.min(opts.count, pool.length));
    }
    return picked.map(function (q) {
      var order = shuffle(q.options.map(function (_, i) { return i; }), rng);
      return {
        id: q.id, subject: q.subject, topic: q.topic || q.chapter || 'সাধারণ',
        chapter: q.chapter || q.topic || 'সাধারণ', difficulty: q.difficulty || 'মাঝারি',
        marks: q.marks || 1, question: q.question,
        options: order.map(function (oi) { return q.options[oi]; }),
        answer: order.indexOf(q.answer), explanation: q.explanation || ''
      };
    });
  }
  // Score a paper. answers[i] = chosen option index or null.
  // marksPerQ: marks for a correct answer. negative: fraction of marksPerQ deducted per wrong (0 = off).
  function scorePaper(paper, answers, marksPerQ, negative) {
    var correct = 0, wrong = 0, unanswered = 0, bySubject = {}, weakMap = {}, chapterTotals = {};
    paper.forEach(function (q, i) {
      if (!bySubject[q.subject]) bySubject[q.subject] = { total: 0, correct: 0, wrong: 0 };
      bySubject[q.subject].total++;
      var key = q.subject + '|' + (q.chapter || q.topic);
      chapterTotals[key] = (chapterTotals[key] || 0) + 1;
      var a = answers[i];
      if (a === null || a === undefined) { unanswered++; }
      else if (a === q.answer) { correct++; bySubject[q.subject].correct++; }
      else {
        wrong++; bySubject[q.subject].wrong++;
        if (!weakMap[key]) weakMap[key] = { subject: q.subject, topic: q.chapter || q.topic, missed: 0, total: 0 };
        weakMap[key].missed++;
      }
    });
    Object.keys(weakMap).forEach(function (k) { weakMap[k].total = chapterTotals[k] || weakMap[k].missed; });
    var totalMarks = Math.round(paper.length * marksPerQ * 100) / 100;
    var raw = correct * marksPerQ - wrong * marksPerQ * (negative || 0);
    var score = Math.max(0, Math.round(raw * 100) / 100);
    var percent = totalMarks ? Math.round(score / totalMarks * 100) : 0;
    var weakTopics = Object.keys(weakMap).map(function (k) { return weakMap[k]; })
      .sort(function (a, b) { return b.missed - a.missed; });
    var weakSubjects = Object.keys(bySubject).map(function (s) {
      var v = bySubject[s];
      return { subject: s, total: v.total, correct: v.correct, wrong: v.wrong,
        pct: v.total ? Math.round(v.correct / v.total * 100) : 0 };
    }).filter(function (v) { return v.wrong > 0; }).sort(function (a, b) { return a.pct - b.pct; });
    return { correct: correct, wrong: wrong, unanswered: unanswered, score: score,
      totalMarks: totalMarks, percent: percent, bySubject: bySubject,
      weakTopics: weakTopics, weakSubjects: weakSubjects };
  }
  function aggregateWeakness(attempts) {
    var bySubject = {};
    (attempts || []).forEach(function (a) {
      Object.keys(a.bySubject || {}).forEach(function (s) {
        if (!bySubject[s]) bySubject[s] = { total: 0, correct: 0 };
        bySubject[s].total += a.bySubject[s].total || 0;
        bySubject[s].correct += a.bySubject[s].correct || 0;
      });
    });
    return Object.keys(bySubject).map(function (s) {
      var v = bySubject[s];
      return { subject: s, total: v.total, correct: v.correct,
        pct: v.total ? Math.round(v.correct / v.total * 100) : 0 };
    }).sort(function (a, b) { return a.pct - b.pct; });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { seededRng: seededRng, shuffle: shuffle, dateSeed: dateSeed,
      buildPaper: buildPaper, scorePaper: scorePaper, aggregateWeakness: aggregateWeakness };
    return;
  }

  // ---------- browser UI ----------
  var bank = window.ILMPATH_QUESTION_BANK || [];
  var subjects = [];
  bank.forEach(function (q) { if (subjects.indexOf(q.subject) < 0) subjects.push(q.subject); });
  function chaptersOf(subject) {
    var list = [];
    bank.forEach(function (q) {
      if (q.subject === subject) {
        var c = q.chapter || q.topic || 'সাধারণ';
        if (list.indexOf(c) < 0) list.push(c);
      }
    });
    return list;
  }
  function chapterCount(subject, chapter, difficulty) {
    return bank.filter(function (q) {
      return q.subject === subject && (q.chapter || q.topic || 'সাধারণ') === chapter &&
        (!difficulty || q.difficulty === difficulty);
    }).length;
  }
  var ATTEMPTS_KEY = 'ilmpath_exam_attempts';
  function bn(n) { return String(n).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }
  function fmt(n) { var s = (Math.round(n * 100) / 100).toString(); return bn(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function attempts() { try { return JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '[]'); } catch (e) { return []; } }

  var MODES = {
    daily: { icon: '🌅', title: 'Daily Quiz — আজকের কুইজ', count: 10, minutes: 10, marksPerQ: 1,
      desc: 'প্রতিদিন নতুন ১০টি প্রশ্ন (সব বিষয় মিশিয়ে)। একই দিনে সবার জন্য একই সেট।' },
    subject: { icon: '📚', title: 'বিষয়ভিত্তিক টেস্ট', count: 8, minutes: 8, marksPerQ: 1,
      desc: 'একটি বিষয় থেকে ৮টি প্রশ্ন।' },
    chapter: { icon: '📖', title: 'Chapter Test — অধ্যায়ভিত্তিক টেস্ট', count: 8, minutes: 8, marksPerQ: 1,
      desc: 'বিষয় ও অধ্যায় বেছে সেই অধ্যায়ের প্রশ্নে টেস্ট দাও। চাইলে কঠিনতার স্তরও বেছে নাও।' },
    model: { icon: '📝', title: 'Full Model Test', count: 30, minutes: 30, marksPerQ: 1, balanced: true,
      desc: 'সব বিষয় থেকে সমানভাবে ৩০টি প্রশ্ন, আসল পরীক্ষার মতো টাইমারসহ।' },
    marks100: { icon: '💯', title: '১০০ নম্বরের মডেল টেস্ট', count: 9999, minutes: 60, totalMarks: 100, balanced: true,
      desc: 'প্রশ্নব্যাংকের সব প্রশ্নে মোট ১০০ নম্বর (প্রশ্ন অনুযায়ী ভাগ করে)।' }
  };

  var state = null, timerId = null;

  function renderPicker() {
    var hist = attempts();
    var today = new Date().toDateString();
    var dailyDone = hist.some(function (a) { return a.mode === 'daily' && new Date(a.date).toDateString() === today; });
    var cards = Object.keys(MODES).map(function (key) {
      var m = MODES[key];
      var count = Math.min(m.count, bank.length);
      var marks = m.totalMarks || count * m.marksPerQ;
      var extra = key === 'marks100'
        ? '<br>সৎ হিসাব: ব্যাংকে এখন ' + bn(bank.length) + 'টি প্রশ্ন, তাই প্রতি প্রশ্নে ' + fmt(100 / bank.length) + ' নম্বর করে মোট ১০০।'
        : '';
      var selStyle = 'padding:10px;border:1.5px solid var(--line);border-radius:12px;font-family:inherit;margin:8px 0;width:100%';
      var subjSel = '';
      if (key === 'subject') {
        subjSel = '<select id="subjectSel" style="' + selStyle + '">' +
          subjects.map(function (s) {
            var c = bank.filter(function (q) { return q.subject === s; }).length;
            return '<option value="' + esc(s) + '">' + esc(s) + ' (' + bn(c) + 'টি প্রশ্ন)</option>';
          }).join('') + '</select>';
      } else if (key === 'chapter') {
        subjSel = '<select id="chSubjectSel" style="' + selStyle + '">' +
          subjects.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') + '</select>' +
          '<select id="chapterSel" style="' + selStyle + '"></select>' +
          '<select id="difficultySel" style="' + selStyle + '">' +
          '<option value="">সব স্তর (সহজ+মাঝারি+কঠিন)</option><option value="সহজ">সহজ</option>' +
          '<option value="মাঝারি">মাঝারি</option><option value="কঠিন">কঠিন</option></select>' +
          '<p id="chapterInfo" style="color:var(--mut);font-size:13px;line-height:1.7"></p>';
      }
      return '<div class="bar"><b style="font-size:17px">' + m.icon + ' ' + m.title + '</b>' +
        (key === 'daily' && dailyDone ? ' <span class="tag">আজ দেওয়া হয়েছে ✅</span>' : '') +
        '<p style="color:var(--mut);font-size:14px;line-height:1.7;margin-top:6px">' + m.desc + extra + '</p>' +
        '<p style="font-size:14px;margin-top:6px">❓ ' + (key === 'chapter' ? 'সর্বোচ্চ ' : '') + bn(count) + 'টি প্রশ্ন · 🏆 ' + fmt(marks) + ' নম্বর · ⏱️ ' + bn(m.minutes) + ' মিনিট</p>' +
        subjSel +
        '<button class="btn" data-start="' + key + '" style="margin-top:10px">▶️ শুরু করো</button></div>';
    }).join('');

    var weak = aggregateWeakness(hist);
    var weakHtml = '';
    if (hist.length && weak.length) {
      weakHtml = '<h2 class="sec">🎯 আমার দুর্বলতা বিশ্লেষণ (সব পরীক্ষা মিলিয়ে)</h2>' + weak.map(function (w) {
        return '<div class="bar" style="margin-bottom:8px"><b>' + esc(w.subject) + '</b> · ' +
          bn(w.correct) + '/' + bn(w.total) + ' সঠিক (' + bn(w.pct) + '%)' +
          '<div class="prog"><i style="width:' + w.pct + '%;' + (w.pct < 40 ? 'background:var(--bad)' : '') + '"></i></div></div>';
      }).join('') +
      '<p style="color:var(--mut);font-size:13px;line-height:1.7">সবচেয়ে দুর্বল বিষয় আগে দেখানো হয়েছে। <a href="practice.html" style="color:var(--blue);font-weight:700">প্র্যাকটিসে</a> সেই বিষয় অনুশীলন করো।</p>';
    }
    var histHtml = '';
    if (hist.length) {
      histHtml = '<h2 class="sec">🕐 সাম্প্রতিক ফলাফল</h2>' + hist.slice(0, 5).map(function (a) {
        return '<div class="item"><span>' + esc(a.title) + '<br><small style="color:var(--mut)">' +
          esc(new Date(a.date).toLocaleString('bn-BD')) + '</small></span>' +
          '<b style="margin-left:auto;color:var(--blue)">' + fmt(a.score != null ? a.score : a.correct) + '/' +
          fmt(a.totalMarks != null ? a.totalMarks : a.total) + ' (' + bn(a.percent) + '%)</b></div>';
      }).join('') + '<a class="btn ghost" href="results.html">📊 সব ফলাফল ইতিহাস</a>';
    }

    $('picker').innerHTML =
      '<p style="color:var(--mut);line-height:1.7;margin-bottom:14px">প্রশ্নব্যাংকে এখন <b>' + bn(bank.length) +
      'টি MCQ</b> (' + bn(subjects.length) + 'টি বিষয়)। প্রশ্ন ও উত্তরের ক্রম প্রতিবার এলোমেলো (random) হবে। ' +
      'ফলাফল এই ডিভাইসে সেভ থাকে।</p>' +
      '<div class="bar"><label style="display:flex;gap:10px;align-items:center;font-weight:700;cursor:pointer">' +
      '<input type="checkbox" id="negToggle" style="width:20px;height:20px"> নেগেটিভ মার্কিং চালু করো' +
      '</label><p style="color:var(--mut);font-size:13px;line-height:1.7;margin-top:6px">চালু থাকলে প্রতি ভুল উত্তরে ওই প্রশ্নের নম্বরের ০.২৫ অংশ (এক-চতুর্থাংশ) কাটা যাবে। উত্তর না দিলে নম্বর কাটবে না।</p></div>' +
      cards + weakHtml + histHtml;
    document.querySelectorAll('[data-start]').forEach(function (b) {
      b.addEventListener('click', function () { startExam(b.getAttribute('data-start')); });
    });
    function fillChapters() {
      var sub = $('chSubjectSel').value;
      $('chapterSel').innerHTML = chaptersOf(sub).map(function (c) {
        return '<option value="' + esc(c) + '">' + esc(c) + ' (' + bn(chapterCount(sub, c, '')) + 'টি প্রশ্ন)</option>';
      }).join('');
      chapterInfo();
    }
    function chapterInfo() {
      var n = chapterCount($('chSubjectSel').value, $('chapterSel').value, $('difficultySel').value);
      $('chapterInfo').textContent = n
        ? 'এই অধ্যায়ে ' + bn(n) + 'টি প্রশ্ন আছে — টেস্টে সর্বোচ্চ ' + bn(Math.min(8, n)) + 'টি আসবে।'
        : 'এই স্তরে এই অধ্যায়ে প্রশ্ন নেই — অন্য স্তর বা "সব স্তর" বেছে নাও।';
    }
    if ($('chSubjectSel')) {
      fillChapters();
      // Deep link from results.html weak topics:
      // exam-center.html?mode=chapter&subject=...&chapter=...
      // Only values that exist in the question bank are applied.
      try {
        var params = new URLSearchParams(window.location.search);
        var wantSubject = params.get('subject'), wantChapter = params.get('chapter');
        if (params.get('mode') === 'chapter' && wantSubject && subjects.indexOf(wantSubject) >= 0) {
          $('chSubjectSel').value = wantSubject;
          fillChapters();
          if (wantChapter && chaptersOf(wantSubject).indexOf(wantChapter) >= 0) {
            $('chapterSel').value = wantChapter;
            chapterInfo();
          }
          $('chSubjectSel').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch (e) {}
      $('chSubjectSel').addEventListener('change', fillChapters);
      $('chapterSel').addEventListener('change', chapterInfo);
      $('difficultySel').addEventListener('change', chapterInfo);
    }
  }

  function startExam(modeKey) {
    var m = MODES[modeKey];
    var subject = modeKey === 'subject' ? $('subjectSel').value
      : modeKey === 'chapter' ? $('chSubjectSel').value : null;
    var chapter = modeKey === 'chapter' ? $('chapterSel').value : null;
    var difficulty = modeKey === 'chapter' ? ($('difficultySel').value || null) : null;
    var pool = bank.filter(function (q) {
      return (!subject || q.subject === subject) &&
        (!chapter || (q.chapter || q.topic || 'সাধারণ') === chapter) &&
        (!difficulty || q.difficulty === difficulty);
    });
    if (!pool.length) { alert('এই অধ্যায়/স্তরে প্রশ্ন নেই। অন্য স্তর বেছে নাও।'); return; }
    var count = Math.min(m.count, pool.length);
    var marksPerQ = m.totalMarks ? m.totalMarks / count : m.marksPerQ;
    var seed = modeKey === 'daily' ? dateSeed() : Math.floor(Math.random() * 1e9);
    var paper = buildPaper(bank, { subject: subject, chapter: chapter, difficulty: difficulty, count: count, seed: seed, balanced: !!m.balanced });
    state = {
      mode: modeKey, subject: subject,
      title: m.title + (subject ? ' — ' + subject : '') + (chapter ? ' · ' + chapter : '') + (difficulty ? ' (' + difficulty + ')' : ''),
      paper: paper, answers: paper.map(function () { return null; }),
      current: 0, marksPerQ: marksPerQ,
      negative: $('negToggle').checked ? 0.25 : 0,
      endsAt: Date.now() + m.minutes * 60000, submitted: false, warned60: false
    };
    $('pickerView').style.display = 'none';
    $('resultView').style.display = 'none';
    $('examView').style.display = 'block';
    $('timerWarn').textContent = ''; clearInterval(timerId); timerId = setInterval(tick, 500); tick();
    renderQuestion(); window.scrollTo(0, 0);
  }

  function tick() {
    if (!state || state.submitted) return;
    var left = Math.max(0, state.endsAt - Date.now());
    var s = Math.ceil(left / 1000);
    $('clock').textContent = bn(String(Math.floor(s / 60)).padStart(2, '0')) + ':' + bn(String(s % 60).padStart(2, '0'));
    $('timerBar').classList.toggle('low', left < 120000);
    if (left <= 60000 && left > 0 && !state.warned60) {
      state.warned60 = true;
      $('timerWarn').textContent = '⚠️ মাত্র ১ মিনিট বাকি!';
    }
    if (left <= 0) submit(true);
  }

  function renderQuestion() {
    var q = state.paper[state.current];
    var answered = state.answers.filter(function (a) { return a !== null; }).length;
    $('ansCount').textContent = 'উত্তর ' + bn(answered) + ' / ' + bn(state.paper.length);
    var pctDone = Math.round(answered / state.paper.length * 100);
    $('ansProg').style.width = pctDone + '%';
    $('ansProgWrap').setAttribute('aria-valuenow', pctDone);
    $('ansProgWrap').setAttribute('aria-valuetext', bn(answered) + ' / ' + bn(state.paper.length) + ' উত্তর');
    $('palette').innerHTML = state.paper.map(function (_, i) {
      return '<button data-pal="' + i + '" aria-label="প্রশ্ন ' + bn(i + 1) + (state.answers[i] !== null ? ', উত্তর দেওয়া' : ', উত্তর বাকি') + '"' +
        (i === state.current ? ' aria-current="true"' : '') + ' class="' +
        (state.answers[i] !== null ? 'answered ' : '') + (i === state.current ? 'current' : '') +
        '">' + bn(i + 1) + '</button>';
    }).join('');
    document.querySelectorAll('[data-pal]').forEach(function (b) {
      b.addEventListener('click', function () { state.current = +b.getAttribute('data-pal'); renderQuestion(); $('qHead').focus(); });
    });
    $('qBox').innerHTML = '<div class="q"><h3 id="qHead" tabindex="-1" class="sr-only" style="position:absolute;left:-9999px">প্রশ্ন ' + bn(state.current + 1) + '</h3><div class="meta">' + esc(q.subject) + ' · প্রশ্ন ' +
      bn(state.current + 1) + ' / ' + bn(state.paper.length) + ' · নম্বর ' + fmt(state.marksPerQ) +
      (state.negative ? ' · ভুলে −' + fmt(state.marksPerQ * state.negative) : '') + '</div>' +
      '<h3>' + esc(q.question) + '</h3>' +
      q.options.map(function (o, oi) {
        return '<button class="opt' + (state.answers[state.current] === oi ? ' sel' : '') +
          '" aria-pressed="' + (state.answers[state.current] === oi) + '" data-opt="' + oi + '">' + 'কখগঘ'[oi] + '. ' + esc(o) + '</button>';
      }).join('') + '</div>';
    document.querySelectorAll('[data-opt]').forEach(function (b) {
      b.addEventListener('click', function () {
        var oi = +b.getAttribute('data-opt');
        state.answers[state.current] = state.answers[state.current] === oi ? null : oi;
        renderQuestion();
        var again = document.querySelector('[data-opt="' + oi + '"]'); if (again) again.focus();
      });
    });
    $('prevBtn').disabled = state.current === 0;
    $('nextBtn').textContent = state.current === state.paper.length - 1 ? 'শেষ প্রশ্ন' : 'পরের ➡️';
  }

  function submit(auto) {
    if (!state || state.submitted) return;
    state.submitted = true; clearInterval(timerId);
    var r = scorePaper(state.paper, state.answers, state.marksPerQ, state.negative);
    var attempt = {
      id: 'att' + Date.now().toString(36), examId: 'exam-center-' + state.mode,
      mode: state.mode, title: state.title, date: new Date().toISOString(),
      total: state.paper.length, correct: r.correct, wrong: r.wrong, unanswered: r.unanswered,
      score: r.score, totalMarks: r.totalMarks, percent: r.percent,
      negative: state.negative, passPercent: 40, passed: r.percent >= 40,
      autoSubmitted: !!auto, bySubject: r.bySubject, weakTopics: r.weakTopics
    };
    try {
      var hist = attempts(); hist.unshift(attempt);
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(hist.slice(0, 200)));
      if (window.Ilm) Ilm.touchActivity();
    } catch (e) {}
    renderResult(attempt, r, auto);
  }

  function renderResult(attempt, r, auto) {
    $('examView').style.display = 'none';
    var subjectRows = Object.keys(r.bySubject).map(function (s) {
      var v = r.bySubject[s], p = v.total ? Math.round(v.correct / v.total * 100) : 0;
      return '<div class="bar" style="margin-bottom:8px"><b>' + esc(s) + '</b> · ' + bn(v.correct) + '/' +
        bn(v.total) + ' সঠিক (' + bn(p) + '%)<div class="prog"><i style="width:' + p + '%;' +
        (p < 40 ? 'background:var(--bad)' : '') + '"></i></div></div>';
    }).join('');
    var chapterWeak = r.weakTopics.length
      ? '<div class="weak"><b>📖 অধ্যায়ভিত্তিক ভুল:</b><br>' + r.weakTopics.map(function (w) {
          return '• ' + esc(w.subject) + ' — ' + esc(w.topic) + ': ' + bn(w.missed) + '/' + bn(w.total) + 'টি ভুল';
        }).join('<br>') + '</div>' : '';
    var weakHtml = r.weakSubjects.length
      ? '<div class="weak"><b>🎯 ভুল বিশ্লেষণ — এই বিষয়গুলো আবার পড়ো:</b><br>' +
        r.weakSubjects.map(function (w) {
          return '• ' + esc(w.subject) + ' — ' + bn(w.wrong) + 'টি ভুল, সঠিক ' + bn(w.pct) + '%';
        }).join('<br>') + '<br><a href="practice.html" style="color:var(--blue);font-weight:700">✍️ প্র্যাকটিসে অনুশীলন করো</a></div>'
      : '<div class="weak" style="background:#e6f7ee;border-color:var(--ok)"><b>🎉 কোনো ভুল উত্তর নেই!</b></div>';
    var review = state.paper.map(function (q, i) {
      var mine = state.answers[i];
      var ok = mine === q.answer;
      return '<div class="q"><div class="meta">' + esc(q.subject) + ' · প্রশ্ন ' + bn(i + 1) + ' ' +
        (mine === null ? '⚪ উত্তর দাওনি' : ok ? '✅ সঠিক' : '❌ ভুল') + '</div><h3>' + esc(q.question) + '</h3>' +
        q.options.map(function (o, oi) {
          var cls = oi === q.answer ? 'right' : (oi === mine ? 'wrong' : '');
          return '<button class="opt ' + cls + '" disabled>' + 'কখগঘ'[oi] + '. ' + esc(o) +
            (oi === mine ? ' ← তোমার উত্তর' : '') + (oi === q.answer ? ' ✓ সঠিক' : '') + '</button>';
        }).join('') +
        (q.explanation ? '<div class="expl" style="display:block">💡 ' + esc(q.explanation) + '</div>' : '') + '</div>';
    }).join('');
    $('resultView').innerHTML =
      '<div class="hero" style="margin-bottom:16px"><div class="motto">' + esc(attempt.title) + '</div>' +
      (auto ? '<p>⏰ সময় শেষ — পরীক্ষা নিজে থেকেই জমা হয়েছে।</p>' : '') +
      '<div class="bigscore">' + fmt(r.score) + ' / ' + fmt(r.totalMarks) + '</div>' +
      '<p style="font-size:17px;font-weight:700">' + bn(r.percent) + '% · ' + (attempt.passed ? '✅ পাস' : '❌ পাস হয়নি') + ' (পাস ৪০%)</p>' +
      '<p>✅ সঠিক ' + bn(r.correct) + 'টি · ❌ ভুল ' + bn(r.wrong) + 'টি · ⚪ উত্তর দাওনি ' + bn(r.unanswered) + 'টি' +
      (state.negative ? '<br>নেগেটিভ মার্কিং: প্রতি ভুলে −' + fmt(state.marksPerQ * state.negative) + ', মোট কেটেছে −' + fmt(r.wrong * state.marksPerQ * state.negative) + ' নম্বর' : '') + '</p>' +
      '<p style="font-size:13px;color:var(--mut)">💾 ফলাফল এই ডিভাইসে সেভ হয়েছে — <a href="results.html" style="color:var(--blue);font-weight:700">ফলাফল ইতিহাস</a> দেখো।</p>' +
      '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<button class="btn" id="retryBtn">🔁 একই পরীক্ষা আবার</button>' +
      '<button class="btn ghost" id="againBtn">🔄 অন্য পরীক্ষা বেছে নাও</button>' +
      '<a class="btn ghost" href="practice.html">✍️ প্র্যাকটিস</a>' +
      '<a class="btn ghost" href="study-tools.html#weak">🎯 দুর্বল টপিক</a></div></div>' +
      '<h2 class="sec">বিষয়ভিত্তিক ফলাফল</h2>' + subjectRows + weakHtml + chapterWeak +
      '<h2 class="sec">উত্তর পর্যালোচনা (সঠিক উত্তর ও ব্যাখ্যাসহ)</h2>' + review;
    $('resultView').style.display = 'block';
    $('retryBtn').addEventListener('click', function () {
      if (state.mode === 'daily' && !confirm('Daily Quiz আজকের জন্য একই সেট — আবার দিলে একই প্রশ্নই আসবে। তবু শুরু করবে?')) return;
      startExam(state.mode);
    });
    $('againBtn').addEventListener('click', function () {
      $('resultView').style.display = 'none'; $('pickerView').style.display = 'block';
      renderPicker(); window.scrollTo(0, 0);
    });
    window.scrollTo(0, 0);
    $('retryBtn').focus();
  }

  $('prevBtn').addEventListener('click', function () { if (state.current > 0) { state.current--; renderQuestion(); $('qHead').focus(); } });
  $('nextBtn').addEventListener('click', function () { if (state.current < state.paper.length - 1) { state.current++; renderQuestion(); $('qHead').focus(); } });
  // 2 keyboard answer selection (1-4 / A-D) and arrow navigation
  document.addEventListener('keydown', function (e) {
    if (!state || state.submitted || $('examView').style.display === 'none') return;
    if ($('confirmModal').classList.contains('open')) {
      if (e.key === 'Escape') { $('confirmModal').classList.remove('open'); $('submitBtn').focus(); }
      return;
    }
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    var map = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3, 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
    if (e.key in map && map[e.key] < state.paper[state.current].options.length) {
      var oi = map[e.key];
      state.answers[state.current] = state.answers[state.current] === oi ? null : oi;
      renderQuestion();
      var b2 = document.querySelector('[data-opt="' + oi + '"]'); if (b2) b2.focus();
    } else if (e.key === 'ArrowRight' && state.current < state.paper.length - 1) { state.current++; renderQuestion(); $('qHead').focus(); }
    else if (e.key === 'ArrowLeft' && state.current > 0) { state.current--; renderQuestion(); $('qHead').focus(); }
  });
  $('submitBtn').addEventListener('click', function () {
    var un = state.answers.filter(function (a) { return a === null; }).length;
    var doneN = state.paper.length - un;
    $('confirmText').textContent = 'উত্তর দিয়েছো ' + bn(doneN) + ' / ' + bn(state.paper.length) + 'টি' +
      (un ? ' — ' + bn(un) + 'টি বাকি (বাকিগুলোতে নম্বর পাবে না, নেগেটিভও কাটবে না)।' : ' — সবগুলোই দেওয়া হয়েছে।') +
      (state.negative ? ' নেগেটিভ মার্কিং চালু: প্রতি ভুলে −' + fmt(state.marksPerQ * state.negative) + '।' : '') +
      ' জমা দিলে উত্তর বদলানো যাবে না।';
    $('confirmModal').classList.add('open');
    $('confirmNo').focus();
  });
  $('confirmNo').addEventListener('click', function () { $('confirmModal').classList.remove('open'); $('submitBtn').focus(); });
  $('confirmYes').addEventListener('click', function () { $('confirmModal').classList.remove('open'); submit(false); });

  if (!bank.length) {
    $('picker').innerHTML = '<div class="bar">⚠️ প্রশ্নব্যাংক লোড হয়নি। পেজটি আবার লোড করো।</div>';
  } else {
    renderPicker();
  }
})();
