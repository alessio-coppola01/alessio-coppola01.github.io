import{g as te,p as oe,u as re,f as ie}from"./gl-3RBPeSyD.js";const ne="attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }",ae=`
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;
  uniform sampler2D uA, uB;
  uniform vec2 uRes, uSizeA, uSizeB, uMouse;
  uniform float uFitA, uFitB, uKeyA, uKeyB, uProg, uTime, uScroll, uMobile;
  const vec3 BG = vec3(0.043, 0.047, 0.055);

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }

  // map screen uv into video uv for cover (fit=0) or contain (fit=1); returns -1 outside
  vec2 fitUv(vec2 uv, vec2 vid, float fit){
    float ra = uRes.x / uRes.y, rv = vid.x / vid.y;
    vec2 s = vec2(1.0);
    if (fit < 0.5) { if (ra > rv) s.y = rv / ra; else s.x = ra / rv; }
    else { if (ra > rv) s.x = ra / rv; else s.y = rv / ra; }
    float zoom = (1.0 + uScroll * 0.12) * mix(1.0, mix(1.25, 1.75, step(1.0, rv)), uMobile); // landscape clips on phones: contain, then zoom in
    return (uv - 0.5) * s / zoom + 0.5;
  }
  vec3 sampleVid(sampler2D t, vec2 uv, vec2 size, float fit, float key){
    vec2 v = fitUv(uv, size, fit);
    if (v.x < 0.0 || v.x > 1.0 || v.y < 0.0 || v.y > 1.0) return BG;
    vec3 c = texture2D(t, v).rgb;
    // lift contrast and push studio backgrounds / floors towards the page colour
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    float grey = 1.0 - smoothstep(0.06, 0.18, sat);           // only neutral greys (floors, backdrops)
    float keep = smoothstep(key, key + 0.3, l);
    c *= mix(1.0, keep, grey * 0.92 * step(0.001, key));
    // feather the clip's borders so its frame edge never shows as a line
    vec2 e = smoothstep(vec2(0.0), vec2(0.07), v) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - v);
    return mix(BG, max(c, BG), e.x * e.y);
  }
  void main(){
    vec2 uv = vUv + uMouse * 0.012;
    vec3 b = sampleVid(uB, uv, uSizeB, uFitB, uKeyB);
    vec3 col = b;
    if (uProg > 0.0) {   // noise only during transitions: idle frames stay cheap on phones
      vec3 a = sampleVid(uA, uv, uSizeA, uFitA, uKeyA);
      float n = fbm(uv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
      // soft organic dissolve: wide feathered noise band, no hard edges or coloured outlines
      float p = uProg * 1.5 - 0.25;
      col = mix(a, b, smoothstep(p - 0.2, p + 0.02, n));
    }
    // radial vignette into the page colour (narrower on phones)
    vec2 q = (vUv - vec2(0.5, mix(0.47, 0.44, uMobile))) * vec2(uRes.x / uRes.y, 1.0);
    float r = length(q / vec2(mix(0.62, 0.55, uMobile), mix(0.56, 0.5, uMobile)));
    float vig = 1.0 - smoothstep(0.45, 1.05, r);
    gl_FragColor = vec4(mix(BG, col, vig * 0.9), 1.0);
  }`;function ue(c,u,S){const e=te(c,{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:"default"});if(!e)return null;const l=oe(e,ne,ae);if(!l)return null;e.useProgram(l);const r=re(e,l,["uA","uB","uRes","uSizeA","uSizeB","uMouse","uFitA","uFitB","uKeyA","uKeyB","uProg","uTime","uScroll","uMobile"]),M=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,M),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);const F=e.getAttribLocation(l,"aPos");e.enableVertexAttribArray(F),e.vertexAttribPointer(F,2,e.FLOAT,!1,0,0),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.uniform1i(r.uA,0),e.uniform1i(r.uB,1);const g=matchMedia("(max-width: 860px), (pointer: coarse)").matches,J=Math.min(devicePixelRatio||1,2);e.uniform1f(r.uMobile,g?1:0);const d=S.duration??6e3,Q=1500,s=u.map(t=>{const o=document.createElement("video");return o.muted=!0,o.loop=!0,o.playsInline=!0,o.preload="none",o.setAttribute("muted",""),o.setAttribute("playsinline",""),o.dataset.src=t.src,o}),w=s.map(()=>{const t=e.createTexture();return e.bindTexture(e.TEXTURE_2D,t),e.texImage2D(e.TEXTURE_2D,0,e.RGB,1,1,0,e.RGB,e.UNSIGNED_BYTE,new Uint8Array([11,12,14])),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t}),D=(t,o)=>{e.activeTexture(e.TEXTURE0+o),e.bindTexture(e.TEXTURE_2D,w[t]);const n=s[t];if(n.readyState>=2&&n.videoWidth)try{e.texImage2D(e.TEXTURE_2D,0,e.RGB,e.RGB,e.UNSIGNED_BYTE,n)}catch{}},h=t=>{const o=s[t];return o.src||(o.src=o.dataset.src,o.preload="auto",o.load()),o},Z=t=>[s[t].videoWidth||16,s[t].videoHeight||9],$=t=>u[t].tall||g?1:0,ee=t=>u[t].key??.06,f=(t,o)=>{const[n,U]=Z(o);e.uniform2f(r["uSize"+t],n,U),e.uniform1f(r["uFit"+t],$(o)),e.uniform1f(r["uKey"+t],ee(o))};let i=0,a=-1,G=0,v=0,I=!1,E=!0,p=d,L=0,m=0,z=0,R=1,x=1;const X=()=>{const t=c.getBoundingClientRect();R=t.width,x=t.height},N=new ResizeObserver(X);N.observe(c),X();const A=()=>!I&&E&&!document.hidden,T=t=>{clearTimeout(v),p=t,L=performance.now(),A()&&u.length>1&&(v=window.setTimeout(()=>k(i+1),t))};function k(t){if(t=(t+u.length)%u.length,t===i||a!==-1){a===-1&&T(d);return}const o=h(t),n=()=>{o.currentTime=0,o.play().catch(()=>{}),a=t,G=performance.now(),m=1e-4,f("B",i),f("A",t),S.onChange?.(t)};o.readyState>=2?n():o.addEventListener("loadeddata",n,{once:!0})}const C=h(0);C.play().catch(()=>{}),f("A",0),f("B",0),C.addEventListener("loadedmetadata",()=>{i===0&&a===-1&&(f("A",0),f("B",0))},{once:!0}),u.length>1&&(h(1),T(d));const K=new IntersectionObserver(([t])=>{E=t.isIntersecting,E?b():y()},{threshold:.05});K.observe(c);const O=()=>document.hidden?y():b();document.addEventListener("visibilitychange",O);function y(){clearTimeout(v),p=Math.max(400,p-(performance.now()-L)),s[i].pause()}function b(){A()&&(s[i].play().catch(()=>{}),T(p))}let B=0,_=0,W=0,V=0;const Y=t=>{W=t.clientX/innerWidth-.5,V=-(t.clientY/innerHeight-.5)};g||addEventListener("pointermove",Y,{passive:!0});let P=0,q=performance.now(),H=0;const j=t=>{P=requestAnimationFrame(j);const o=Math.min(.05,(t-q)/1e3);if(q=t,!A())return;H+=o;const n=1-Math.pow(.05,o);if(B+=(W-B)*n,_+=(V-_)*n,a!==-1&&(m=Math.min(1,(t-G)/Q),m>=1)){const U=i;i=a,a=-1,m=0,f("B",i),s[U].pause(),h((i+1)%u.length),T(d)}ie(c,R,x,J)&&e.viewport(0,0,c.width,c.height),D(i,1),a!==-1&&D(a,0),e.uniform2f(r.uRes,R,x),e.uniform2f(r.uMouse,B,_),e.uniform1f(r.uTime,H),e.uniform1f(r.uProg,a!==-1?m:0),e.uniform1f(r.uScroll,z),e.drawArrays(e.TRIANGLE_STRIP,0,4)};return P=requestAnimationFrame(j),{goTo:t=>{clearTimeout(v),k(t)},pause:t=>{I=t,t?y():b()},setScroll:t=>{z=t},dispose:()=>{cancelAnimationFrame(P),clearTimeout(v),K.disconnect(),N.disconnect(),document.removeEventListener("visibilitychange",O),removeEventListener("pointermove",Y),s.forEach(t=>{t.pause(),t.removeAttribute("src"),t.load()}),w.forEach(t=>e.deleteTexture(t)),e.deleteBuffer(M),e.deleteProgram(l)}}}export{ue as createReel};
