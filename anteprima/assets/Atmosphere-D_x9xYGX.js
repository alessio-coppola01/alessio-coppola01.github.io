import{g as P,p as M,u as D,f as R}from"./gl-3RBPeSyD.js";const H=`
  attribute vec3 aPos; attribute float aSize; attribute float aSeed; attribute float aDepth;
  uniform float uTime, uScroll, uPx, uH, uAspect;
  uniform vec2 uMouse;
  varying float vAlpha; varying float vSoft;
  const float F = 2.1445;                    // 1 / tan(25deg): 50deg vertical field of view
  void main(){
    vec3 p = aPos;
    float t = uTime * (0.05 + aDepth * 0.05);
    p.x += sin(t + aSeed * 6.28) * (0.25 + aDepth * 0.35);
    p.y += cos(t * 0.8 + aSeed * 4.0) * (0.2 + aDepth * 0.3);
    // scroll parallax: near layers move faster, wrap vertically
    p.y = mod(p.y + uScroll * (0.6 + aDepth * 1.8) + uH, uH * 2.0) - uH;
    p.xy += uMouse * (0.15 + aDepth * 0.6);
    float w = 10.0 - p.z;                     // camera at z = 10 looking down -z
    gl_Position = vec4(p.x * F / uAspect, p.y * F, 0.0, w);
    gl_PointSize = aSize * uPx * (1.0 + aDepth * 2.4) * (12.0 / w);
    float tw = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed) + aSeed * 20.0);
    vAlpha = tw * mix(0.55, 0.28, aDepth);
    vSoft = mix(0.15, 0.55, aDepth);          // near = blurrier (bokeh)
  }`,T=`
  precision mediump float;
  varying float vAlpha; varying float vSoft;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(1.0 - vSoft, 1.0, d);
    a *= mix(1.0, 0.75 + 0.25 * smoothstep(0.6, 0.95, d), vSoft); // slight bokeh rim
    vec3 col = mix(vec3(0.23, 0.72, 0.47), vec3(0.55, 0.95, 0.75), 1.0 - d);
    gl_FragColor = vec4(col * a * vAlpha, a * vAlpha);
  }`;function _(i){const e=P(i,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"low-power"});if(!e)return null;const r=M(e,H,T);if(!r)return null;e.useProgram(r);const o=D(e,r,["uTime","uScroll","uPx","uH","uAspect","uMouse"]),u=matchMedia("(max-width: 860px), (pointer: coarse)").matches,c=Math.min(devicePixelRatio||1,1.5),s=u?80:190,d=9,h=new Float32Array(s*6);for(let t=0;t<s;t++){const a=Math.pow(Math.random(),1.6);h.set([(Math.random()-.5)*22,(Math.random()-.5)*d*2,-6+a*10,1.2+Math.random()*3.5*(.4+a),Math.random(),a],t*6)}const v=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,v),e.bufferData(e.ARRAY_BUFFER,h,e.STATIC_DRAW);const n=(t,a,l)=>{const y=e.getAttribLocation(r,t);e.enableVertexAttribArray(y),e.vertexAttribPointer(y,a,e.FLOAT,!1,24,l*4)};n("aPos",3,0),n("aSize",1,3),n("aSeed",1,4),n("aDepth",1,5),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE),e.clearColor(0,0,0,0),e.uniform1f(o.uPx,c),e.uniform1f(o.uH,d);let A=0,g=0,f=0,m=0;const x=t=>{A=t.clientX/innerWidth-.5,g=-(t.clientY/innerHeight-.5)};u||addEventListener("pointermove",x,{passive:!0});let p=0,S=!1,w=performance.now(),b=0;const F=t=>{p=requestAnimationFrame(F);const a=Math.min(.05,(t-w)/1e3);if(w=t,S||document.hidden)return;b+=a;const l=1-Math.pow(.04,a);f+=(A-f)*l,m+=(g-m)*l,R(i,innerWidth,innerHeight,c)&&e.viewport(0,0,i.width,i.height),e.uniform1f(o.uAspect,innerWidth/innerHeight),e.uniform1f(o.uTime,b),e.uniform1f(o.uScroll,scrollY/innerHeight*1.2),e.uniform2f(o.uMouse,f,m),e.clear(e.COLOR_BUFFER_BIT),e.drawArrays(e.POINTS,0,s)};return p=requestAnimationFrame(F),{pause:t=>{S=t},dispose:()=>{cancelAnimationFrame(p),removeEventListener("pointermove",x),e.deleteBuffer(v),e.deleteProgram(r)}}}export{_ as createAtmosphere};
