// IlmPath — shared behaviour (service worker, live search, filter chips)
if (!window.__ilmpathAppInit) { // duplicate <script> include guard: bind listeners once
  window.__ilmpathAppInit = true;
  if ('serviceWorker' in navigator) { window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }
  var initApp = function () {
    var s = document.getElementById('siteSearch');
    var activeFilter = 'all';
    // Search and chip filter compose (AND) instead of resurrecting each other's hidden cards.
    function applyFilter() {
      var q = s ? s.value.trim().toLowerCase() : '';
      var tokens = q ? q.split(/\s+/) : []; // multi-word query: every word must match, any order
      var anySearchHit = false;
      document.querySelectorAll('[data-search],[data-subject]').forEach(function (card) {
        var hit = true;
        if (tokens.length && card.hasAttribute('data-search')) {
          var hay = (card.getAttribute('data-search') || '').toLowerCase();
          hit = tokens.every(function (t) { return hay.indexOf(t) > -1; });
          if (hit) anySearchHit = true;
        }
        if (hit && activeFilter !== 'all' && card.hasAttribute('data-subject')) {
          hit = card.getAttribute('data-subject') === activeFilter;
        }
        card.style.display = hit ? '' : 'none';
      });
      var n = document.getElementById('noResult');
      if (n) n.style.display = (q && !anySearchHit) ? 'block' : 'none';
    }
    if (s) s.addEventListener('input', applyFilter);
    document.querySelectorAll('.chip[data-filter]').forEach(function (chip) {
      chip.setAttribute('aria-pressed', chip.classList.contains('on') ? 'true' : 'false');
      chip.addEventListener('click', function () {
        document.querySelectorAll('.chip[data-filter]').forEach(function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        chip.classList.add('on'); chip.setAttribute('aria-pressed', 'true');
        activeFilter = chip.getAttribute('data-filter') || 'all';
        applyFilter();
      });
    });
  };
  // Run now if the DOM is already parsed (late/async include), else wait for it.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
  else initApp();
}
