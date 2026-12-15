// IlmPath Phase 1 — shared behaviour
function betaNotice(feature){
  var m=document.getElementById('betaModal');
  if(m){document.getElementById('betaText').textContent=feature+' — এই ফিচারটি পরের ধাপে (অ্যাকাউন্ট সিস্টেমসহ) আসছে। এখন beta সংস্করণে কোর্স, MCQ প্র্যাকটিস ও রুটিন ব্যবহার করা যাবে।';m.classList.add('open');}
}
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){});});}
document.addEventListener('DOMContentLoaded',function(){
  var m=document.getElementById('betaModal');
  if(m){m.addEventListener('click',function(e){if(e.target===m)m.classList.remove('open');});
    var c=document.getElementById('betaClose');if(c)c.addEventListener('click',function(){m.classList.remove('open');});}
  document.querySelectorAll('[data-beta]').forEach(function(el){
    el.addEventListener('click',function(e){e.preventDefault();betaNotice(el.getAttribute('data-beta'));});
  });
  // live search filter over [data-search] cards
  var s=document.getElementById('siteSearch');
  if(s){s.addEventListener('input',function(){
    var q=s.value.trim().toLowerCase(),any=false;
    document.querySelectorAll('[data-search]').forEach(function(card){
      var hit=card.getAttribute('data-search').toLowerCase().indexOf(q)>-1;
      card.style.display=hit?'':'none';if(hit)any=true;
    });
    var n=document.getElementById('noResult');if(n)n.style.display=any?'none':'block';
  });}
  // course subject filter chips
  document.querySelectorAll('.chip[data-filter]').forEach(function(chip){
    chip.addEventListener('click',function(){
      document.querySelectorAll('.chip[data-filter]').forEach(function(c){c.classList.remove('on');});
      chip.classList.add('on');
      var f=chip.getAttribute('data-filter');
      document.querySelectorAll('[data-subject]').forEach(function(card){
        card.style.display=(f==='all'||card.getAttribute('data-subject')===f)?'':'none';
      });
    });
  });
});
