import{W as Y,aP as j,aH as J,X as Q,M as Z,aw as $,k as ee,c as i,S as te,C as oe}from"./three-DSC8hID2.js";const ae="varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",re=`
  precision highp float;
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
    float zoom = (1.0 + uScroll * 0.12) * mix(1.0, 1.75, uMobile * step(1.0, rv)); // landscape clips on phones: contain, then zoom in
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
    c *= mix(1.0, keep, grey * 0.92);
    return max(c, BG);
  }
  void main(){
    vec2 uv = vUv + uMouse * 0.012;
    vec3 a = sampleVid(uA, uv, uSizeA, uFitA, uKeyA);
    vec3 b = sampleVid(uB, uv, uSizeB, uFitB, uKeyB);
    float n = fbm(uv * uRes / min(uRes.x, uRes.y) * 4.5 + uTime * 0.05);
    // soft organic dissolve: wide feathered noise band, no hard edges or coloured outlines
    float p = uProg * 1.5 - 0.25;
    float m = smoothstep(p - 0.2, p + 0.02, n);
    vec3 col = mix(a, b, m);
    // radial vignette into the page colour (narrower on phones)
    vec2 q = (vUv - vec2(0.5, mix(0.47, 0.44, uMobile))) * vec2(uRes.x / uRes.y, 1.0);
    float r = length(q / vec2(mix(0.62, 0.55, uMobile), mix(0.56, 0.5, uMobile)));
    float vig = 1.0 - smoothstep(0.45, 1.05, r);
    gl_FragColor = vec4(mix(BG, col, vig * 0.9), 1.0);
  }`;function ie(h,r,z){let u;try{u=new Y({canvas:h,antialias:!1,alpha:!1,powerPreference:"high-performance"})}catch{return null}const p=matchMedia("(max-width: 860px), (pointer: coarse)").matches;u.setPixelRatio(Math.min(devicePixelRatio||1,p?1.25:1.5)),u.setClearColor(723982,1);const g=z.duration??6e3,I=1500,n=r.map(e=>{const t=document.createElement("video");return t.muted=!0,t.loop=!0,t.playsInline=!0,t.preload="none",t.setAttribute("muted",""),t.setAttribute("playsinline",""),t.dataset.src=e.src,t}),s=n.map(e=>{const t=new j(e);return t.colorSpace=J,t.minFilter=Q,t.generateMipmaps=!1,t}),y=e=>{const t=n[e];return t.src||(t.src=t.dataset.src,t.preload="auto",t.load()),t},l=e=>new i(n[e].videoWidth||16,n[e].videoHeight||9),v=e=>r[e].tall||p?1:0,m=e=>r[e].key??.06,o={uA:{value:s[0]},uB:{value:s[0]},uRes:{value:new i(1,1)},uSizeA:{value:new i(16,9)},uSizeB:{value:new i(16,9)},uMouse:{value:new i},uFitA:{value:v(0)},uFitB:{value:v(0)},uKeyA:{value:m(0)},uKeyB:{value:m(0)},uProg:{value:0},uTime:{value:0},uScroll:{value:0},uMobile:{value:p?1:0}},b=new Z(new $(2,2),new ee({vertexShader:ae,fragmentShader:re,uniforms:o})),F=new te;F.add(b);const X=new oe;let a=0,c=-1,T=0,d=0,P=!1,S=!0,x=g,k=0;const E=()=>{const e=h.getBoundingClientRect();u.setSize(e.width,e.height,!1),o.uRes.value.set(e.width,e.height)},K=new ResizeObserver(E);K.observe(h),E();const B=()=>!P&&S&&!document.hidden,w=e=>{clearTimeout(d),x=e,k=performance.now(),B()&&r.length>1&&(d=window.setTimeout(()=>C(a+1),e))};function C(e){if(e=(e+r.length)%r.length,e===a||c!==-1){c===-1&&w(g);return}const t=y(e),f=()=>{t.currentTime=0,t.play().catch(()=>{}),c=e,T=performance.now(),o.uB.value=s[a],o.uSizeB.value=l(a),o.uFitB.value=v(a),o.uKeyB.value=m(a),o.uA.value=s[e],o.uSizeA.value=l(e),o.uFitA.value=v(e),o.uKeyA.value=m(e),o.uProg.value=1e-4,z.onChange?.(e)};t.readyState>=2?f():t.addEventListener("loadeddata",f,{once:!0})}const G=y(0);G.play().catch(()=>{});const _=()=>{o.uSizeA.value=l(0),o.uSizeB.value=l(0)};G.addEventListener("loadedmetadata",_,{once:!0}),r.length>1&&(y(1),w(g));const L=new IntersectionObserver(([e])=>{S=e.isIntersecting,S?M():A()},{threshold:.05});L.observe(h);const U=()=>document.hidden?A():M();document.addEventListener("visibilitychange",U);function A(){clearTimeout(d),x=Math.max(400,x-(performance.now()-k)),n[a].pause()}function M(){B()&&(n[a].play().catch(()=>{}),w(x))}const V=new i,q=new i,D=e=>q.set(e.clientX/innerWidth-.5,-(e.clientY/innerHeight-.5));p||addEventListener("pointermove",D,{passive:!0});let R=0,O=performance.now(),W=0;const H=e=>{R=requestAnimationFrame(H);const t=Math.min(.05,(e-O)/1e3);if(O=e,!!B()){if(W+=t,o.uTime.value=W,V.lerp(q,1-Math.pow(.05,t)),o.uMouse.value.copy(V),c!==-1){const f=Math.min(1,(e-T)/I);if(o.uProg.value=f,f>=1){const N=a;a=c,c=-1,o.uProg.value=0,o.uB.value=s[a],o.uSizeB.value=l(a),o.uFitB.value=v(a),o.uKeyB.value=m(a),n[N].pause(),y((a+1)%r.length),w(g)}}u.render(F,X)}};return R=requestAnimationFrame(H),{goTo:e=>{clearTimeout(d),C(e)},pause:e=>{P=e,e?A():M()},setScroll:e=>{o.uScroll.value=e},dispose:()=>{cancelAnimationFrame(R),clearTimeout(d),L.disconnect(),K.disconnect(),document.removeEventListener("visibilitychange",U),removeEventListener("pointermove",D),n.forEach(e=>{e.pause(),e.removeAttribute("src"),e.load()}),s.forEach(e=>e.dispose()),b.geometry.dispose(),b.material.dispose(),u.dispose()}}}export{ie as createReel};
