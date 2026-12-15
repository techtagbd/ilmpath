/* Owner popup — once per day. Config via window.OWNER_POPUP before load. */
(function(){
  var cfg=window.OWNER_POPUP||{};
  var KEY=cfg.key||'ilmpath-owner-popup-date';
  var brand=cfg.brand||'IlmPath (ইলমপাথ)';
  var tagline=cfg.tagline||'জ্ঞানের পথে, সাফল্যের সাথে।';
  var btnText=cfg.button||'পড়াশোনা শুরু করো →';
  var accent=cfg.accent||'#1663ff';
  var today=new Date().toISOString().slice(0,10);
  var seen=null; try{seen=localStorage.getItem(KEY);}catch(e){}
  if(seen===today)return;
  var style=document.createElement('style');
  style.textContent=
   '.owner-pop{position:fixed;inset:0;background:#0b1526b8;display:none;align-items:center;justify-content:center;z-index:9999;padding:16px}'+
   '.owner-pop.open{display:flex}'+
   '.owner-pop .box{position:relative;background:#fff;color:#12233f;border-radius:20px;overflow:hidden;max-width:360px;width:100%;box-shadow:0 24px 60px #0006;font-family:inherit}'+
   '.owner-pop img{width:100%;height:300px;object-fit:cover;object-position:top;display:block}'+
   '.owner-pop .in{padding:18px 20px 22px;text-align:center}'+
   '.owner-pop .role{color:'+accent+';font-weight:800;font-size:13px}'+
   '.owner-pop h3{font-size:22px;margin:4px 0}'+
   '.owner-pop p{font-size:14px;line-height:1.7;margin:6px 0 14px}'+
   '.owner-pop .go{background:'+accent+';color:#fff;border:0;border-radius:12px;padding:12px 20px;font-size:15px;font-weight:800;cursor:pointer;width:100%}'+
   '.owner-pop .x{position:absolute;top:10px;right:10px;width:40px;height:40px;border:0;border-radius:50%;background:#12233fcc;color:#fff;font-size:20px;cursor:pointer;z-index:2}'+
   '.owner-pop .x:focus-visible,.owner-pop .go:focus-visible{outline:3px solid '+accent+';outline-offset:2px}'+
   '@media(max-height:640px){.owner-pop img{height:210px}}';
  document.head.appendChild(style);
  var modal=document.createElement('div');
  modal.className='owner-pop'; modal.id='ownerModal';
  modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','ownerTitle'); modal.setAttribute('aria-describedby','ownerDesc');
  modal.innerHTML='<div class="box">'+
   '<button class="x" id="ownerClose" type="button" aria-label="পপআপ বন্ধ করো">✕</button>'+
   '<img src="owner.jpg" alt="সাইদী আহমেদ — '+brand+'-এর স্বত্বাধিকারী ও প্রতিষ্ঠাতা" width="360" height="300">'+
   '<div class="in"><div class="role">স্বত্বাধিকারী ও প্রতিষ্ঠাতা</div>'+
   '<h3 id="ownerTitle">সাইদী আহমেদ</h3>'+
   '<p id="ownerDesc">আসসালামু আলাইকুম! '+brand+'-এ স্বাগতম 🎓<br>'+tagline+'</p>'+
   '<button class="go" id="ownerStart" type="button">'+btnText+'</button></div></div>';
  document.body.appendChild(modal);
  var closeBtn=modal.querySelector('#ownerClose'),startBtn=modal.querySelector('#ownerStart'),lastFocus=null;
  function close(){
    modal.classList.remove('open');
    try{localStorage.setItem(KEY,today);}catch(e){}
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
  setTimeout(function(){modal.classList.add('open');closeBtn.focus();document.addEventListener('keydown',onKey);},600);
})();
