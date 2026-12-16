/* Admin Bot v2 site sync: add <script>window.ADMIN_SITE='ilmpath'|'smdigital'</script>
   then <script src="admin-sync.js" defer></script> before </body> on both sites. */
(function(){
 var SITE=window.ADMIN_SITE||(location.hostname.indexOf('ilmpath')>-1?'ilmpath':'smdigital');
 var URL_='https://yopzyutrnygvckswrdug.supabase.co';
 var KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvcHp5dXRybnlndmNrc3dyZHVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMjQ2MzQsImV4cCI6MjExMjkwMDYzNH0.dt1WKmHz0K-japibP4A2Hml8YJvAi-gI1lGPfePXaWM';
 function get(p){return fetch(URL_+'/rest/v1/'+p,{headers:{apikey:KEY,Authorization:'Bearer '+KEY}}).then(function(r){return r.ok?r.json():[]}).catch(function(){return[]})}
 function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
 Promise.all([
  get('announcements?site=eq.'+SITE+'&active=eq.true&order=pinned.desc,created_at.desc&limit=5'),
  get('site_settings?site=eq.'+SITE)
 ]).then(function(res){
  var anns=res[0]||[], settings={};
  (res[1]||[]).forEach(function(s){settings[s.key]=s.value});
  // maintenance overlay
  var m=settings.maintenance;
  if(m&&m.on){var o=document.createElement('div');
   o.style.cssText='position:fixed;inset:0;z-index:99999;background:#0b1e3a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:sans-serif';
   o.innerHTML='<h1>🛠️ সাময়িক বন্ধ</h1><p>'+esc(m.message||'সাইটের কাজ চলছে, শীঘ্রই ফিরছি ইনশাআল্লাহ।')+'</p>';
   document.body.appendChild(o);return;}
  // feature toggles hide links
  var f=settings.features||{}, map={exam:'exam',study:'study-room',certificate:'certificate',premium:'premium',order:'order',mahfil:'mahfil'};
  Object.keys(map).forEach(function(k){if(f[k]===false){
   document.querySelectorAll('a[href*="'+map[k]+'"]').forEach(function(a){a.style.display='none'});}});
  // notice + announcements banner
  var items=[];
  if(settings.notice&&settings.notice.text)items.push({id:'notice',title:settings.notice.text,body:'',urgent:false});
  anns.forEach(function(a){items.push(a)});
  items=items.filter(function(a){return !localStorage.getItem('ann_dismiss_'+a.id)});
  if(!items.length)return;
  var bar=document.createElement('div');
  bar.style.cssText='position:sticky;top:0;z-index:9998;font-family:sans-serif';
  bar.innerHTML=items.map(function(a){
   return '<div style="padding:10px 14px;color:#fff;background:'+(a.urgent?'#c62828':'#1565c0')+';display:flex;gap:10px;align-items:center">'
   +(a.image_url?'<img src="'+esc(a.image_url)+'" style="height:36px;border-radius:6px">':'')
   +'<div style="flex:1"><b>'+(a.pinned?'📌 ':'')+esc(a.title)+'</b>'+(a.body?'<div style="font-size:13px">'+esc(a.body)+'</div>':'')+'</div>'
   +'<button data-ann="'+esc(a.id)+'" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer">✕</button></div>'}).join('');
  document.body.insertBefore(bar,document.body.firstChild);
  bar.addEventListener('click',function(e){var id=e.target.getAttribute&&e.target.getAttribute('data-ann');
   if(id){localStorage.setItem('ann_dismiss_'+id,'1');e.target.parentNode.remove();}});
 }).catch(function(){});
})();
