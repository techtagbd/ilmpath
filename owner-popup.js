/* Owner popup — once per day. Config via window.OWNER_POPUP before load. */
(function(){
  var cfg=window.OWNER_POPUP||{};
  var KEY=(cfg.key||'ilmpath-owner-popup-date')+'-flag';
  var brand=cfg.brand||'IlmPath (ইলমপাথ)';
  var tagline=cfg.tagline||'জ্ঞানের পথে, সাফল্যের সাথে।';
  var btnText=cfg.button||'পড়াশোনা শুরু করো →';
  var accent=/^#[0-9a-f]{3,8}$/i.test(cfg.accent||'')?cfg.accent:'#1663ff'; // accent goes into CSS: hex only
  // Config text goes into innerHTML/attributes: escape it so a stray quote/tag cannot break the popup.
  function esc(t){return String(t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  brand=esc(brand);tagline=esc(tagline);btnText=esc(btnText);
  var _d=new Date();var today=_d.getFullYear()+'-'+String(_d.getMonth()+1).padStart(2,'0')+'-'+String(_d.getDate()).padStart(2,'0');
  if(document.getElementById('ownerModal'))return; // duplicate include: never stack two popups
  var seen=null; try{seen=localStorage.getItem(KEY);}catch(e){}
  if(seen!==today){try{seen=sessionStorage.getItem(KEY);}catch(e){}} // localStorage blocked (private mode): fall back to session
  if(seen===today)return;
  function markSeen(){try{localStorage.setItem(KEY,today);}catch(e){} try{sessionStorage.setItem(KEY,today);}catch(e){}}
  var style=document.createElement('style');
  style.textContent=
   '.owner-pop{position:fixed;inset:0;background:#0b1526b8;display:none;align-items:center;justify-content:center;z-index:9999;padding:16px}'+
   '.owner-pop.open{display:flex;animation:ownerFade .35s ease both}'+
   '.owner-pop .box{position:relative;background:#fff;color:#12233f;border-radius:24px;overflow:hidden;max-width:360px;width:100%;box-shadow:0 24px 60px #0006;font-family:inherit;animation:ownerPop .5s cubic-bezier(.2,1.4,.4,1) both}'+
   '.owner-pop .avatar{width:176px;height:176px;margin:28px auto 2px;border-radius:50%;padding:5px;background:conic-gradient(from 210deg,'+accent+',#22c55e,#f59e0b,'+accent+');box-shadow:0 14px 34px #0003;transform-origin:12% 50%;will-change:transform;animation:ownerFlag 2.6s ease-in-out infinite,ownerPulse 2.4s ease-in-out infinite,ownerRing 6s linear infinite}'+
   '.owner-pop .avatar img{width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:50% 14%;display:block;border:4px solid #fff;box-sizing:border-box}'+
   '.owner-pop .in{padding:14px 20px 22px;text-align:center}'+
   '.owner-pop .role{color:'+accent+';font-weight:800;font-size:13px}'+
   '.owner-pop h3{font-size:22px;margin:4px 0}'+
   '.owner-pop p{font-size:14px;line-height:1.7;margin:6px 0 14px}'+
   '.owner-pop .go{background:'+accent+';color:#fff;border:0;border-radius:12px;padding:12px 20px;font-size:15px;font-weight:800;cursor:pointer;width:100%;transition:transform .2s}'+
   '.owner-pop .go:hover{transform:translateY(-2px)}'+
   '.owner-pop .x{position:absolute;top:10px;right:10px;width:40px;height:40px;border:0;border-radius:50%;background:#12233fcc;color:#fff;font-size:20px;cursor:pointer;z-index:2}'+
   '.owner-pop .x:focus-visible,.owner-pop .go:focus-visible{outline:3px solid '+accent+';outline-offset:2px}'+
   '@keyframes ownerFade{from{opacity:0}to{opacity:1}}'+
   '@keyframes ownerPop{from{opacity:0;transform:scale(.88) translateY(18px)}to{opacity:1;transform:scale(1) translateY(0)}}'+
   '@keyframes ownerFlag{0%,100%{transform:perspective(600px) rotateY(-7deg) skewY(-2.5deg) translateY(0)}25%{transform:perspective(600px) rotateY(3deg) skewY(1.5deg) translateY(-5px)}50%{transform:perspective(600px) rotateY(8deg) skewY(3deg) translateY(-8px)}75%{transform:perspective(600px) rotateY(-2deg) skewY(-1deg) translateY(-4px)}}'+
   '@keyframes ownerRing{to{filter:hue-rotate(18deg)}}'+
   '@keyframes ownerPulse{0%,100%{box-shadow:0 14px 34px #0003,0 0 0 0 '+accent+'55}50%{box-shadow:0 18px 38px #0003,0 0 0 14px '+accent+'00}}'+
   '@media(max-height:640px){.owner-pop .avatar{width:132px;height:132px;margin-top:20px}}'+
   '@media(prefers-reduced-motion:reduce){.owner-pop.open,.owner-pop .box,.owner-pop .avatar{animation:none}.owner-pop .go{transition:none}}';
  document.head.appendChild(style);
  var modal=document.createElement('div');
  modal.className='owner-pop'; modal.id='ownerModal';
  modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','ownerTitle'); modal.setAttribute('aria-describedby','ownerDesc');
  modal.innerHTML='<div class="box">'+
   '<button class="x" id="ownerClose" type="button" aria-label="পপআপ বন্ধ করো">✕</button>'+
   '<div class="avatar"><img src="owner.jpg" alt="সাইদী আহমেদ — '+brand+'-এর স্বত্বাধিকারী ও প্রতিষ্ঠাতা" width="176" height="176"></div>'+
   '<div class="in"><div class="role">স্বত্বাধিকারী ও প্রতিষ্ঠাতা</div>'+
   '<h3 id="ownerTitle">সাইদী আহমেদ</h3>'+
   '<p id="ownerDesc">আসসালামু আলাইকুম! '+brand+'-এ স্বাগতম 🎓<br>'+tagline+'</p>'+
   '<button class="go" id="ownerStart" type="button">'+btnText+'</button></div></div>';
  document.body.appendChild(modal);
  var closeBtn=modal.querySelector('#ownerClose'),startBtn=modal.querySelector('#ownerStart'),lastFocus=null;
  function close(){
    modal.classList.remove('open');
    markSeen();
    document.removeEventListener('keydown',onKey);
    if(lastFocus&&lastFocus.focus)lastFocus.focus();
  }
  function onKey(e){
    if(e.key==='Escape')close();
    if(e.key==='Tab'){
      var f=[closeBtn,startBtn],i=f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus();
    }
  }
  closeBtn.addEventListener('click',close);
  startBtn.addEventListener('click',close);
  modal.addEventListener('click',function(e){if(e.target===modal)close();});
  lastFocus=document.activeElement;
  // Mark seen when shown, not only on close: leaving the page without closing must not re-show it all day.
  setTimeout(function(){modal.classList.add('open');markSeen();closeBtn.focus();document.addEventListener('keydown',onKey);},600);
})();
