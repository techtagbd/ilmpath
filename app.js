// IlmPath — shared behaviour (service worker, live search, filter chips)
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){});});}
document.addEventListener('DOMContentLoaded',function(){
  var s=document.getElementById('siteSearch');
  if(s){s.addEventListener('input',function(){
    var q=s.value.trim().toLowerCase(),any=false;
    document.querySelectorAll('[data-search]').forEach(function(card){
      var hit=card.getAttribute('data-search').toLowerCase().indexOf(q)>-1;
      card.style.display=hit?'':'none';if(hit)any=true;
    });
    var n=document.getElementById('noResult');if(n)n.style.display=any?'none':'block';
  });}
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
