// How smooth the page is on the device in hand. Loaded only by the address with ?fps, never by the normal visits.
// It leads the way (down to the end, back to the top, down again), counts the frames, and writes a report to copy, which says whether the test was done in full:
// everybody does the same, so one device can be compared with another. Nothing is stored and nothing is sent: the text goes only where its reader pastes it.
(function(){
  var W=window,d=document,raf=W.requestAnimationFrame.bind(W),now=function(){return performance.now()};
  var MAX=90000,DT=new Float32Array(MAX),JS=new Float32Array(MAX),AT=new Uint8Array(MAX),n=0;            // one line per frame: how long it took, how much of it was the page's own work, where (place * 2 + moving + pass * 16)
  var PLACES=[['.hero','Prima schermata'],['#work','Lavori'],['#about','Chi sono'],['#toolkit','Strumenti'],['.bye','Saluto'],['#contact','Contatti'],[0,'Galleria']],tops=[];
  var js=0,last=0,y=0,moved=-1e9,on=false,ready=0,t0=0,bad=[],long=[],dots=[],cv,gal,box,num,tip,few=0,since=0,h=innerHeight,full=1e9;
  var STEPS=['\u2193 1 di 3: scorri piano fino in fondo','\u2191 2 di 3: ora torna su, fino in cima','\u2193 3 di 3: scendi di nuovo fino in fondo','Fatto, un attimo...'],NAMES=['1\u00aa discesa','risalita','2\u00aa discesa'],pass=0,left=0,took=[],aside=0,turned=false,wide=0,busy=false,hush,lastIn=0;
  W.__fps=true;
  // which version of the site this is: the date the server gives to the page. Asked at once, because Safari forgets it later; without one a browser answers with the time of now
  var made=new Date(d.lastModified);made=Date.now()-made>20000?made.toLocaleString('it-IT'):'';

  // the work of every animation of the page, added up frame by frame, and the name of the heaviest
  var top=0,who='';
  W.requestAnimationFrame=function(f){return raf(function(t){var a=now();try{f(t)}finally{a=now()-a;js+=a;if(a>top){top=a;who=f.name}}})};

  function measure(){tops=PLACES.map(function(p){var e=p[0]&&d.querySelector(p[0]);return e?e.getBoundingClientRect().top+scrollY:1e9});h=innerHeight;full=d.documentElement.scrollHeight;if(Math.abs(innerWidth-wide)>60)turned=true}
  function place(){if(gal)return 6;for(var i=5;i>0;i--)if(y+h/2>=tops[i])return i;return 0}
  function density(){cv=cv||d.getElementById('world');return cv&&cv.clientWidth&&!d.documentElement.classList.contains('no-world')?+(cv.width/cv.clientWidth).toFixed(2):0}
  function clock(t){return ((t-t0)/1000).toFixed(1)+' s'}

  raf(function frame(t){raf(frame);
    var dt=t-last,work=js,name=who;js=top=0;who='';last=t;if(!on)return;
    if(d.hidden||dt<=0||dt>5000)return;                                                                  // the page was put aside: not a slow frame
    if(n<MAX){var p=place(),m=t-moved<160?1:0;DT[n]=dt;JS[n]=work;AT[n++]=p*2+m+Math.min(pass,2)*16;if(!gal)lead(t);
      if(dt>50){bad.push({t:t,dt:dt,js:work,w:name,p:p,m:m,k:Math.min(pass,2),y:Math.round(y)});if(bad.length>60){bad.sort(function(a,b){return b.dt-a.dt});bad.length=30}}}
    few++;if(t-since>500){num.textContent=Math.round(few*1000/(t-since))+' fps';few=0;since=t;
      var q=density(),o=d.querySelector('.over iframe');if(!dots.length||dots[dots.length-1].q!==q)dots.push({q:q,t:t,p:place()});
      gal=o;try{var w=o&&o.contentWindow;if(w&&!w.__seen){w.__seen=1;w.addEventListener('scroll',function(){moved=now()},{passive:true})}}catch(e){}}
  });
  // the end of the page or its top reached: on to the next step. After the last one it closes by itself
  function lead(t){if(pass>2)return;var up=pass===1,there=up?y<h*.05:y+h>full-h*.08,off=up?y+h<full-h*.12:y>h*.08;
    if(!left&&off)left=t;if(!there||!left)return;
    took[pass++]=(t-left)/1000;left=0;if(faults().length)return stop();
    clearTimeout(hush);tip.textContent=STEPS[pass];box.style.background='#2f6b48';setTimeout(function(){box.style.background='#0b1512'},1400);if(pass>2)setTimeout(stop,2500)}
  // while the test runs the page can only be scrolled: a link or the menu would jump over some of it
  addEventListener('click',function(e){if(!busy||box.contains(e.target))return;e.preventDefault();e.stopImmediatePropagation();tip.textContent='Per ora solo scorrere: i link tornano alla fine';clearTimeout(hush);hush=setTimeout(function(){tip.textContent=STEPS[pass]},2200)},true)
  addEventListener('scroll',function(){y=scrollY;moved=now()},{passive:true});
  addEventListener('world-part',function(e){if(/^(desk|post)$/.test(e.detail.k)&&e.detail.p>=1)lastIn=now()});   // the desk and the mailbox, the last to come
  d.addEventListener('visibilitychange',function(){last=now();js=0;if(on&&d.hidden)aside++});

  // what the browser itself says about its slow frames, where it does (Chrome and the like)
  try{new PerformanceObserver(function(l){if(on)l.getEntries().forEach(function(e){var s=(e.scripts||[]).slice().sort(function(a,b){return b.duration-a.duration})[0];
    long.push({t:e.startTime,all:e.duration,block:e.blockingDuration||0,before:e.renderStart?e.renderStart-e.startTime:-1,style:e.styleAndLayoutStart?e.startTime+e.duration-e.styleAndLayoutStart:0,s:s?(s.sourceFunctionName||s.invoker||'')+' '+String(s.sourceURL||'').split('/').pop().split('?')[0]+' '+Math.round(s.duration)+' ms':''});
    if(long.length>60){long.sort(function(a,b){return b.all-a.all});long.length=30}})}).observe({type:'long-animation-frame'})}catch(e){}

  function pick(A,k,ok){var a=[];for(var i=0;i<n;i++)if(ok(i))a.push(A[i]);a.sort(function(x,z){return x-z});return a.length?a[Math.min(a.length-1,Math.floor(a.length*k))]:0}
  function line(name,ok){var c=0,s=0,slow=0;for(var i=0;i<n;i++)if(ok(i)){c++;s+=DT[i];if(DT[i]>50)slow++}
    return s<400?'':name+': '+Math.round(c*1000/s)+' fps, 1% peggiore '+Math.round(1000/pick(DT,.99,ok))+', lavoro '+pick(JS,.5,ok).toFixed(1)+'/'+pick(JS,.95,ok).toFixed(1)+' ms, scatti '+slow+' ('+(s/1000).toFixed(0)+' s)\n'}
  // one place, pass by pass: down, up, down
  function row(name,k){var F=[],L=[],S=[],any=0;for(var q=0;q<3;q++){var c=0,s=0,w=0,ok=function(i){return AT[i]>>4===q&&(AT[i]&15)>>1===k};for(var i=0;i<n;i++)if(ok(i)){c++;s+=DT[i];if(DT[i]>50)w++}
      any+=c;F.push(s<200?'-':Math.round(c*1000/s));L.push(s<200?'-':Math.round(1000/pick(DT,.99,ok)));S.push(s<200?'-':w)}
    return any?name+': fps '+F.join(' / ')+', 1% peggiore '+L.join(' / ')+', scatti '+S.join(' / ')+'\n':''}
  // is this a test to compare with the others? Every step has to go through every section between the first and the last, without haste
  function faults(){var no=[];took.forEach(function(t,q){var S=[0,0,0,0,0,0,0];for(var i=0;i<n;i++)if(AT[i]>>4===q)S[(AT[i]&15)>>1]+=DT[i];
      var miss=PLACES.filter(function(p,k){return k>0&&k<5&&S[k]<(q===1?25:60)}).map(function(p){return p[1]});
      if(q!==1&&t<4)no.push(NAMES[q]+' troppo veloce');else if(miss.length)no.push(NAMES[q]+' a salti, senza passare da '+miss.join(', '))});
    if(turned)no.push('schermo girato o finestra cambiata');return no}
  function verdict(){var no=faults(),but=[];if(pass<3&&!no.length)no.push('fermata al passo '+(pass+1)+' di 3');if(aside)but.push('pagina messa da parte '+aside+(aside>1?' volte':' volta'));
    return{ok:!no.length,why:no.join(', '),txt:(no.length?'DA RIFARE ('+no.join(', ')+')':'COMPLETA')+(but.length?', nota: '+but.join(', '):'')}}

  function device(ok){var u=navigator.userAgentData,g='';try{var x=cv&&(cv.getContext('webgl2')||cv.getContext('webgl')),e=x&&x.getExtension('WEBGL_debug_renderer_info');g=x?x.getParameter(e?e.UNMASKED_RENDERER_WEBGL:x.RENDERER):''}catch(_){}
    var done=function(v){ok([(v&&v.model?v.model+', ':'')+(v&&v.platform?v.platform+' '+(v.platformVersion||''):navigator.platform||''),g||'nessuna'])};
    if(u&&u.getHighEntropyValues)u.getHighEntropyValues(['model','platformVersion']).then(done,function(){done()});else done()}

  function share(a,b){var c=0;for(var i=0;i<n;i++)if(DT[i]>=a&&DT[i]<b)c++;return Math.round(c*100/(n||1))+'%'}
  function report(idle,ok){device(function(D){
    var c=navigator.connection,m=performance.memory,by=performance.getEntriesByType('resource').reduce(function(s,e){return s+(e.transferSize||0)},0),all=function(){return true},
      R='PROVA FPS 5, '+verdict().txt+'\n'+new Date().toLocaleString('it-IT')+'\n'+
      'Versione del sito: '+(made?'pubblicata '+made:'sconosciuta')+'\n'+
      'Tempi: '+(took.length?took.map(function(t,i){return NAMES[i]+' '+t.toFixed(0)+' s'}).join(', '):'nessun passo finito')+'\n'+
      'Dispositivo: '+D[0]+'\nGrafica: '+D[1]+'\n'+
      'Schermo: finestra '+innerWidth+'x'+innerHeight+', intero '+screen.width+'x'+screen.height+', densità '+(+devicePixelRatio).toFixed(2)+'\n'+
      'Limite del telefono a pagina ferma, senza disegnare nulla: '+idle+' fps\n'+
      'Fotogrammi: a 120 o quasi '+share(0,10.5)+', a 90 '+share(10.5,13.5)+', a 60 '+share(13.5,20)+', a 40 '+share(20,28)+', a 30 '+share(28,50)+', scatti '+share(50,1e9)+'\n'+
      'Processore: '+(navigator.hardwareConcurrency||'?')+' core, memoria '+(navigator.deviceMemory||'?')+' GB'+(m?', usati dalla pagina '+Math.round(m.usedJSHeapSize/1048576)+' MB':'')+'\n'+
      'Caricamento: '+(ready/1000).toFixed(1)+' s, '+(by>3e4?(by/1048576).toFixed(1)+' MB':'file già nel telefono')+(c&&c.effectiveType?', rete '+c.effectiveType:'')+(window.__ahead?', rete lenta: aperta prima, il resto a '+(lastIn?(lastIn/1000).toFixed(1)+' s':'?'):'')+'\n'+
      'Impostazioni: movimento ridotto '+(matchMedia('(prefers-reduced-motion:reduce)').matches?'sì':'no')+', testo x'+(+(getComputedStyle(d.documentElement).getPropertyValue('--big')||1)).toFixed(2)+', lingua '+d.documentElement.lang+'\n'+
      'Nitidezza 3D: '+dots.map(function(q,i){return (q.q?'x'+q.q:'3D spento')+(i?' da '+clock(q.t)+' in '+PLACES[q.p][1]:'')}).join(' > ')+'\n\n'+
      line('TUTTO',all)+NAMES.map(function(N,q){return line(N+', scorrendo',function(i){return AT[i]>>4===q&&AT[i]&1})}).join('')+line('da fermo',function(i){return !(AT[i]&1)})+
      '\n1\u00aa discesa / risalita / 2\u00aa discesa\n';
    PLACES.forEach(function(p,k){R+=row(p[1],k)});
    bad.sort(function(a,b){return b.dt-a.dt});long.sort(function(a,b){return b.all-a.all});
    if(bad.length)R+='\nScatti più lunghi:\n'+bad.slice(0,10).map(function(b){return clock(b.t)+' '+PLACES[b.p][1]+' (y '+b.y+', '+NAMES[b.k]+(b.m?'':', fermo')+'): '+Math.round(b.dt)+' ms, di cui lavoro '+Math.round(b.js)+(b.js>8&&b.w?' ('+b.w+')':'')}).join('\n')+'\n';
    if(long.length)R+='\nPerché, secondo il browser:\n'+long.slice(0,6).map(function(b){return clock(b.t)+': '+Math.round(b.all)+' ms, pagina bloccata '+Math.round(b.block)+(b.before<0?', nessun disegno':', attesa prima del disegno '+Math.round(b.before))+', impaginazione '+Math.round(b.style)+(b.s?', '+b.s:'')}).join('\n')+'\n';
    ok(R+'\n'+navigator.userAgent)})}

  function el(t,css,txt){var e=d.createElement(t);e.style.cssText=css;if(txt)e.textContent=txt;return e}
  var BTN='font:600 16px/1 system-ui,sans-serif;color:#08110d;background:#b6e3b0;border:0;border-radius:22px;padding:14px 18px;min-height:44px;cursor:pointer';
  function start(){if(box)return;ready=now();y=scrollY;wide=innerWidth;measure();   // the width only now: up in the head of the page it is not the true one yet
    if(W.ResizeObserver)new ResizeObserver(measure).observe(d.body);addEventListener('resize',measure);
    box=el('div','position:fixed;left:10px;bottom:10px;z-index:400;display:flex;align-items:center;gap:10px;max-width:calc(100% - 20px);padding:6px 6px 6px 14px;border-radius:28px;background:#0b1512;color:#eef3ea;font:600 15px/1.25 system-ui,sans-serif;transform:translateZ(0)');
    num=el('span','min-width:56px;white-space:nowrap;font-variant-numeric:tabular-nums','...');tip=el('span','flex:1;font-weight:500;font-size:15px',STEPS[0]);tip.setAttribute('role','status');
    var b=el('button',BTN+';background:#26382f;color:#eef3ea;font-weight:500','Stop');b.onclick=stop;box.appendChild(num);box.appendChild(tip);box.appendChild(b);d.body.appendChild(box);
    setTimeout(function(){t0=last=since=now();few=0;js=0;on=true},600);busy=true}
  // before the report, one second with the page at rest and the 3D stopped: how many frames this phone gives when nobody asks it anything
  function rest(ok){var H=d.documentElement.classList,mine=!H.contains('away'),c=0,a;if(mine)H.add('away');raf(function f(t){if(!a)a=t;else c++;if(t-a<1000)return raf(f);if(mine)H.remove('away');ok(Math.round(c*1000/(t-a)))})}
  function stop(){if(!on)return;on=false;tip.textContent=STEPS[3];rest(function(idle){report(idle,function(R){var V=verdict();
    var p=el('div','position:fixed;inset:0;z-index:500;display:flex;flex-direction:column;gap:12px;padding:16px;background:#0b1512;color:#eef3ea;font:16px/1.4 system-ui,sans-serif'),
      a=el('textarea','flex:1;min-height:0;width:100%;box-sizing:border-box;resize:none;border:0;border-radius:12px;padding:12px;background:#14221c;color:#eef3ea;font:13px/1.5 ui-monospace,monospace;user-select:text;-webkit-user-select:text'),
      r=el('div','display:flex;flex-wrap:wrap;gap:10px'),c=el('button',BTN,'Copia'),s=el('button',BTN,'Condividi'),k=el('button',BTN,'Rifai la prova'),dim=';background:#26382f;color:#eef3ea';
    (V.ok?k:c).style.cssText+=dim;(V.ok?k:c).style.color='#eef3ea';if(!V.ok)c.textContent='Copia lo stesso';
    p.setAttribute('role','dialog');p.setAttribute('aria-label','Risultati');a.readOnly=true;a.value=R;a.setAttribute('aria-label','Risultati');
    c.onclick=function(){var ok=function(){c.textContent='Copiato'},no=function(){a.focus();a.select();a.setSelectionRange(0,R.length);try{d.execCommand('copy')?ok():c.textContent='Tieni premuto sul testo'}catch(e){c.textContent='Tieni premuto sul testo'}};
      try{navigator.clipboard.writeText(R).then(ok,no)}catch(e){no()}};
    s.onclick=function(){navigator.share({text:R}).catch(function(){})};
    k.onclick=function(){var l=d.documentElement.lang;location.replace(location.pathname+'?fps'+(l==='en'?'':'&lang='+l))};      // from the beginning, as at the first visit
    p.appendChild(el('strong','font-size:20px',V.ok?'Prova completata':'Prova non completa'));p.appendChild(el('span','',V.ok?'Ora tocca '+(navigator.share?'Condividi o ':'')+'Copia e manda il testo a chi te lo ha chiesto.':'Motivo: '+V.why+'. Cos\u00ec non si pu\u00f2 confrontare con le altre: tocca Rifai la prova e segui i tre passi, solo scorrendo.'));
    p.appendChild(a);if(!V.ok)r.appendChild(k);if(navigator.share&&V.ok)r.appendChild(s);r.appendChild(c);if(V.ok)r.appendChild(k);p.appendChild(r);d.body.appendChild(p);busy=false;(V.ok?c:k).focus({preventScroll:true})})})}
  if(W.__revealed)start();else addEventListener('world-reveal',start,{once:true});
})();
