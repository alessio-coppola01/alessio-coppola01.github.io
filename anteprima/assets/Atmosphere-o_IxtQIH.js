import{W as H,S as F,P as T,a6 as W,y as l,k as C,aO as E,c as d,ab as L}from"./three-DSC8hID2.js";const R=`
  attribute float aSize; attribute float aSeed; attribute float aDepth;
  uniform float uTime, uScroll, uPx, uH;
  uniform vec2 uMouse;
  varying float vAlpha; varying float vSoft;
  void main(){
    vec3 p = position;
    float t = uTime * (0.05 + aDepth * 0.05);
    p.x += sin(t + aSeed * 6.28) * (0.25 + aDepth * 0.35);
    p.y += cos(t * 0.8 + aSeed * 4.0) * (0.2 + aDepth * 0.3);
    // scroll parallax: near layers move faster, wrap vertically
    p.y = mod(p.y + uScroll * (0.6 + aDepth * 1.8) + uH, uH * 2.0) - uH;
    p.xy += uMouse * (0.15 + aDepth * 0.6);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPx * (1.0 + aDepth * 2.4) * (12.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed) + aSeed * 20.0);
    vAlpha = tw * mix(0.55, 0.28, aDepth);
    vSoft = mix(0.15, 0.55, aDepth);        // near = blurrier (bokeh)
  }`,_=`
  varying float vAlpha; varying float vSoft;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(1.0 - vSoft, 1.0, d);
    a *= mix(1.0, 0.75 + 0.25 * smoothstep(0.6, 0.95, d), vSoft); // slight bokeh rim
    vec3 col = mix(vec3(0.23, 0.72, 0.47), vec3(0.55, 0.95, 0.75), 1.0 - d);
    gl_FragColor = vec4(col * a * vAlpha, a * vAlpha);
  }`;function B(D){let t;try{t=new H({canvas:D,alpha:!0,antialias:!1,powerPreference:"low-power"})}catch{return null}const u=matchMedia("(max-width: 860px), (pointer: coarse)").matches,m=Math.min(devicePixelRatio||1,u?1.25:1.5);t.setPixelRatio(m),t.setClearColor(0,0);const v=new F,n=new T(50,1,.1,50);n.position.z=10;const r=u?90:190,h=9,i=new Float32Array(r*3),f=new Float32Array(r),w=new Float32Array(r),S=new Float32Array(r);for(let e=0;e<r;e++){const o=Math.pow(Math.random(),1.6);S[e]=o,i[e*3]=(Math.random()-.5)*22,i[e*3+1]=(Math.random()-.5)*h*2,i[e*3+2]=-6+o*10,f[e]=1.2+Math.random()*3.5*(.4+o),w[e]=Math.random()}const a=new W;a.setAttribute("position",new l(i,3)),a.setAttribute("aSize",new l(f,1)),a.setAttribute("aSeed",new l(w,1)),a.setAttribute("aDepth",new l(S,1));const s={uTime:{value:0},uScroll:{value:0},uPx:{value:m},uH:{value:h},uMouse:{value:new d}},g=new C({vertexShader:R,fragmentShader:_,uniforms:s,transparent:!0,depthWrite:!1,blending:E});v.add(new L(a,g));const x=new d,A=new d,M=e=>{A.set(e.clientX/innerWidth-.5,-(e.clientY/innerHeight-.5))},c=()=>{t.setSize(innerWidth,innerHeight,!1),n.aspect=innerWidth/innerHeight,n.updateProjectionMatrix()};c(),addEventListener("resize",c),u||addEventListener("pointermove",M,{passive:!0});let p=0,y=!1,b=performance.now(),P=0;const z=e=>{p=requestAnimationFrame(z);const o=Math.min(.05,(e-b)/1e3);b=e,!(y||document.hidden)&&(P+=o,x.lerp(A,1-Math.pow(.04,o)),s.uTime.value=P,s.uScroll.value=scrollY/innerHeight*1.2,s.uMouse.value.copy(x),t.render(v,n))};return p=requestAnimationFrame(z),{pause:e=>{y=e},dispose:()=>{cancelAnimationFrame(p),removeEventListener("resize",c),removeEventListener("pointermove",M),a.dispose(),g.dispose(),t.dispose()}}}export{B as createAtmosphere};
