/* 共同導覽：每一頁都是獨立的 HTML，這裡只負責畫出同一套導覽 */
(function(){
  var root=document.documentElement.dataset.root||'./';
  var here=document.documentElement.dataset.page||'home';
  // done: 已完成的頁面；其他顯示「製作中」
  var DONE=(document.documentElement.dataset.done||'home').split(',');
  var P=[
    ['home','首頁','',''],
    ['north','北部','north/','雨港、老城、溫泉與山海步道'],
    ['central','中部','central/','山線、湖泊、農場與老聚落'],
    ['south','南部','south/','古都、廟埕、港都與恆春半島'],
    ['east','東部','east/','縱谷、海岸公路與部落'],
    ['islands','離島','islands/','澎湖、金門、馬祖、綠島、蘭嶼、小琉球'],
    ['food','美食','food/','早餐、小吃、夜市與各地名物'],
    ['transport','交通','transport/','高鐵、台鐵、自駕、充電與船班'],
    ['stay','住宿','stay/','怎麼選區域與住宿'],
    ['seasons','季節','seasons/','一年 12 個月的花季與節慶'],
    ['weather','天氣・雨天','weather/','颱風、東北季風與雨天備案'],
    ['with','旅伴','with/','帶小孩、帶長輩的安排'],
    ['trips','我們的行程','trips/','2026 年起排好的台灣旅行']
  ];
  function href(k){var p=P.filter(function(x){return x[0]===k})[0];return root+(p?p[2]:'')+(p&&p[2]?'':'index.html')}
  function on(k){return DONE.indexOf(k)>=0}
  function a(k,label,cls){return '<a href="'+href(k)+'"'+(k===here?' aria-current="page"':'')+(on(k)?'':' class="soon" aria-disabled="true" title="製作中"')+'>'+label+'</a>'}
  var top=document.getElementById('twtop');
  if(top){top.innerHTML='<a class="brand" href="'+root+'index.html"><b>台灣旅行手冊</b><span>從新竹出發</span></a><nav class="dnav" aria-label="主要分頁">'+
    ['home','north','central','south','east','islands','food','transport','seasons'].map(function(k){var p=P.filter(function(x){return x[0]===k})[0];return a(k,p[1])}).join('')+
    '<button type="button" data-more style="font-size:14.5px;padding:8px 12px">更多</button></nav>'}
  var I={home:'<path d="M3 11l9-7 9 7v9H3z"/>',area:'<path d="M12 3c4 4 5 8 2 12-1 2-1 4 0 6M7 6c-2 3-2 7 1 10"/>',food:'<path d="M5 3v8a3 3 0 0 0 6 0V3M8 3v18M16 3c2 2 3 5 3 8h-3v10"/>',go:'<circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M3 13l2-6h14l2 6v4h-2M9 17h6"/>',more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'};
  function ic(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+I[n]+'</svg>'}
  var regions=['north','central','south','east','islands'];
  var b=document.createElement('nav');b.className='bnav';b.setAttribute('aria-label','主要分頁');
  b.innerHTML=a('home',ic('home')+'首頁').replace('<a ','<a ')+
    '<button type="button" data-sheet="area"'+(regions.indexOf(here)>=0?' aria-current="page"':'')+'>'+ic('area')+'地區</button>'+
    a('food',ic('food')+'美食')+a('transport',ic('go')+'交通')+
    '<button type="button" data-sheet="more"'+(['stay','seasons','weather','with','trips'].indexOf(here)>=0?' aria-current="page"':'')+'>'+ic('more')+'更多</button>';
  document.body.appendChild(b);
  var sh=document.createElement('div');sh.className='sheet';sh.innerHTML='<div class="bg" data-close></div><div class="pn" role="dialog" aria-modal="true" aria-labelledby="shh"><h2 id="shh"></h2><div class="ls"></div></div>';
  document.body.appendChild(sh);
  function open(kind){var ks=kind==='area'?regions:['stay','seasons','weather','with','trips'];
    sh.querySelector('h2').textContent=kind==='area'?'選一個地區':'更多分頁';
    sh.querySelector('.ls').innerHTML=ks.map(function(k){var p=P.filter(function(x){return x[0]===k})[0];return '<a href="'+href(k)+'"'+(on(k)?'':' class="soon" aria-disabled="true"')+'><span>'+(kind==='area'?'<i class="dot d-'+k[0].replace('i','i')+'" style="margin-right:8px"></i>':'')+'<b>'+p[1]+'</b></span><small>'+(on(k)?p[3]:'製作中')+'</small></a>'}).join('');
    sh.classList.add('on');var f=sh.querySelector('a:not(.soon)');(f||sh.querySelector('.pn')).focus&&setTimeout(function(){(f||sh.querySelector('.pn')).focus()},0)}
  function close(){sh.classList.remove('on')}
  document.addEventListener('click',function(e){var t=e.target.closest('[data-sheet]');if(t){open(t.dataset.sheet);return}
    if(e.target.closest('[data-more]')){open('more');return}if(e.target.closest('[data-close]'))close()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
})();
