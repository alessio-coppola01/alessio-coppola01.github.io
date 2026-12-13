import{g as ae,p as se,u as ue,f as ce}from"./gl-3RBPeSyD.js";const le="attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }",fe=`
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;
  uniform sampler2D uA, uB;
  uniform vec2 uRes, uSizeA, uSizeB;
  uniform float uFitA, uFitB, uZoomA, uZoomB, uProg, uTime;
  const vec3 BG = vec3(0.043, 0.047, 0.055);
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }


  vec3 sampleVid(sampler2D t, vec2 uv, vec2 vid, float fit, float zoom){
    float ra = uRes.x / uRes.y, rv = vid.x / vid.y;
    vec2 s = vec2(1.0);
    if (fit < 0.5) { if (ra > rv) s.y = rv / ra; else s.x = ra / rv; }   // cover
    else { if (ra > rv) s.x = ra / rv; else s.y = rv / ra; }              // contain
    vec2 v = (uv - 0.5) * s / zoom + 0.5;
    if (v.x < 0.0 || v.x > 1.0 || v.y < 0.0 || v.y > 1.0) return BG;
    vec2 e = smoothstep(vec2(0.0), vec2(0.15), v) * smoothstep(vec2(0.0), vec2(0.15), 1.0 - v);
    return mix(BG, texture2D(t, v).rgb, e.x * e.y);
  }
  void main(){
    vec3 a = sampleVid(uA, vUv, uSizeA, uFitA, uZoomA);
    vec3 b = sampleVid(uB, vUv, uSizeB, uFitB, uZoomB);
    float n = fbm(vUv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
    // soft organic dissolve: wide feathered noise band, no hard edges or coloured outlines
    float p = uProg * 1.5 - 0.25;
    gl_FragColor = vec4(mix(a, b, smoothstep(p - 0.2, p + 0.02, n)), 1.0);
  }`;function de(l,f,u,W){const g=matchMedia("(max-width: 860px), (pointer: coarse)").matches,v=W.duration??6e3,H=1500,L=t=>u[t].tall||g?1:0,n=u.map((t,i)=>{const o=document.createElement("video");return o.muted=!0,o.loop=!0,o.playsInline=!0,o.preload="none",o.setAttribute("muted",""),o.setAttribute("playsinline",""),o.setAttribute("aria-hidden","true"),o.className="reel-v",o.dataset.src=t.src,o.addEventListener("loadedmetadata",()=>{g&&!u[i].tall&&o.videoWidth>=o.videoHeight&&o.classList.add("zoom"),O(i)}),l.insertBefore(o,f),o}),F=t=>n[t].classList.contains("zoom")?1.6:1;let h=1,T=1;function O(t){const i=n[t];if(!i.videoWidth)return;const o=i.videoWidth/i.videoHeight,c=h/T,d=F(t);let R,x;c>o==(L(t)===1)?(x=T,R=T*o):(R=h,x=h/o),R*=d,x*=d,Object.assign(i.style,{width:`${R}px`,height:`${x}px`,left:`${(h-R)/2}px`,top:`${(T-x)/2}px`})}const C=new ResizeObserver(()=>{h=l.clientWidth||1,T=l.clientHeight||1,n.forEach((t,i)=>O(i))});C.observe(l);const p=t=>{const i=n[t];return i.src||(i.src=i.dataset.src,i.preload="auto",i.load()),i},e=ae(f,{antialias:!1,alpha:!1,depth:!1,stencil:!1,preserveDrawingBuffer:!1}),m=e?se(e,le,fe):null;let a={},U=null,P=null,w=null;const oe=Math.min(devicePixelRatio||1,g?1.5:1.25);if(e&&m){e.useProgram(m),a=ue(e,m,["uA","uB","uRes","uSizeA","uSizeB","uFitA","uFitB","uZoomA","uZoomB","uProg","uTime"]),w=e.createBuffer(),e.bindBuffer(e.ARRAY_BUFFER,w),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);const t=e.getAttribLocation(m,"aPos");e.enableVertexAttribArray(t),e.vertexAttribPointer(t,2,e.FLOAT,!1,0,0),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0);const i=o=>{const c=e.createTexture();return e.activeTexture(e.TEXTURE0+o),e.bindTexture(e.TEXTURE_2D,c),e.texImage2D(e.TEXTURE_2D,0,e.RGB,1,1,0,e.RGB,e.UNSIGNED_BYTE,new Uint8Array([11,12,14])),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),c};U=i(0),P=i(1),e.uniform1i(a.uA,0),e.uniform1i(a.uB,1)}const re=!!(e&&m);let r=0,s=-1,D=0,E=0,Z=!1,S=!0,B=v,$=0,G=0;const I=()=>!Z&&S&&!document.hidden,A=t=>{clearTimeout(E),B=t,$=performance.now(),I()&&u.length>1&&(E=window.setTimeout(()=>k(r+1),t))},V=(t,i,o)=>{if(e&&(e.activeTexture(e.TEXTURE0+t),e.bindTexture(e.TEXTURE_2D,i),o.readyState>=2))try{e.texImage2D(e.TEXTURE_2D,0,e.RGB,e.RGB,e.UNSIGNED_BYTE,o)}catch{}},Y=(t,i)=>{if(!e)return;const o=l.getBoundingClientRect();ce(f,o.width,o.height,oe)&&e.viewport(0,0,f.width,f.height);const c=n[s],d=n[r];V(0,U,c),V(1,P,d),e.uniform2f(a.uRes,o.width,o.height),e.uniform2f(a.uSizeA,c.videoWidth||16,c.videoHeight||9),e.uniform2f(a.uSizeB,d.videoWidth||16,d.videoHeight||9),e.uniform1f(a.uFitA,L(s)),e.uniform1f(a.uFitB,L(r)),e.uniform1f(a.uZoomA,F(s)),e.uniform1f(a.uZoomB,F(r)),e.uniform1f(a.uProg,t),e.uniform1f(a.uTime,i/1e3),e.drawArrays(e.TRIANGLE_STRIP,0,4)},ne=()=>{const t=r;r=s,s=-1,n[r].classList.add("on"),n[t].classList.remove("on"),window.setTimeout(()=>{s===-1&&f.classList.remove("on"),n[t].pause()},160),p((r+1)%u.length),A(v)},q=t=>{if(s===-1)return;const i=Math.min(1,(t-D)/H);Y(i,t),i>=1?ne():G=requestAnimationFrame(q)};function k(t){if(t=(t+u.length)%u.length,t===r||s!==-1){s===-1&&A(v);return}const i=p(t),o=()=>{i.currentTime=0,i.play().catch(()=>{}),s=t,D=performance.now(),W.onChange?.(t),re?(Y(0,D),f.classList.add("on"),G=requestAnimationFrame(q)):(i.classList.add("on","fading"),window.setTimeout(()=>{i.classList.remove("fading"),n[r].classList.remove("on"),n[r].pause(),r=t,s=-1,p((r+1)%u.length),A(v)},H))};i.readyState>=2?o():i.addEventListener("loadeddata",o,{once:!0})}const j=p(0);j.classList.add("on"),j.play().catch(()=>{}),u.length>1&&(p(1),A(v));const K=new IntersectionObserver(([t])=>{S=t.isIntersecting,S?X():z()},{threshold:.05});K.observe(l);const J=()=>document.hidden?z():X();document.addEventListener("visibilitychange",J);function z(){clearTimeout(E),B=Math.max(400,B-(performance.now()-$)),n[r].pause()}function X(){I()&&(n[r].play().catch(()=>{}),A(B))}let _=0,b=0,N=0,M=0,Q=0,y=0;const ee=()=>{l.style.transform=`translate3d(${(-_*16).toFixed(2)}px, ${(b*12).toFixed(2)}px, 0) scale(${(1+Q*.12).toFixed(4)})`},te=()=>{_+=(N-_)*.06,b+=(M-b)*.06,ee(),y=Math.abs(N-_)+Math.abs(M-b)>5e-4?requestAnimationFrame(te):0},ie=t=>{N=t.clientX/innerWidth-.5,M=-(t.clientY/innerHeight-.5),!y&&I()&&(y=requestAnimationFrame(te))};return g||addEventListener("pointermove",ie,{passive:!0}),{goTo:t=>{clearTimeout(E),k(t)},pause:t=>{Z=t,t?z():X()},setScroll:t=>{Q=t,ee()},dispose:()=>{cancelAnimationFrame(G),cancelAnimationFrame(y),clearTimeout(E),K.disconnect(),C.disconnect(),document.removeEventListener("visibilitychange",J),removeEventListener("pointermove",ie),n.forEach(t=>{t.pause(),t.removeAttribute("src"),t.load(),t.remove()}),e&&(e.deleteTexture(U),e.deleteTexture(P),e.deleteBuffer(w),e.deleteProgram(m))}}}export{de as createReel};
