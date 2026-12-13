function F(t,e){try{return t.getContext("webgl",e)||t.getContext("experimental-webgl",e)}catch{return null}}function y(t,e,n){const r=(c,s)=>{const l=t.createShader(c);return t.shaderSource(l,s),t.compileShader(l),t.getShaderParameter(l,t.COMPILE_STATUS)?l:(console.warn(t.getShaderInfoLog(l)),null)},a=r(t.VERTEX_SHADER,e),u=r(t.FRAGMENT_SHADER,n);if(!a||!u)return null;const i=t.createProgram();return t.attachShader(i,a),t.attachShader(i,u),t.linkProgram(i),t.getProgramParameter(i,t.LINK_STATUS)?i:(console.warn(t.getProgramInfoLog(i)),null)}function T(t,e,n){const r={};return n.forEach(a=>r[a]=t.getUniformLocation(e,a)),r}function E(t,e,n,r){const a=Math.max(1,Math.round(e*r)),u=Math.max(1,Math.round(n*r));return t.width===a&&t.height===u?!1:(t.width=a,t.height=u,!0)}const R=`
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
  }`,D=`
  precision mediump float;
  varying float vAlpha; varying float vSoft;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(1.0 - vSoft, 1.0, d);
    a *= mix(1.0, 0.75 + 0.25 * smoothstep(0.6, 0.95, d), vSoft); // slight bokeh rim
    vec3 col = mix(vec3(0.23, 0.72, 0.47), vec3(0.55, 0.95, 0.75), 1.0 - d);
    gl_FragColor = vec4(col * a * vAlpha, a * vAlpha);
  }`;function H(t){const e=F(t,{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"low-power"});if(!e)return null;const n=y(e,R,D);if(!n)return null;e.useProgram(n);const r=T(e,n,["uTime","uScroll","uPx","uH","uAspect","uMouse"]),a=matchMedia("(max-width: 860px), (pointer: coarse)").matches,u=Math.min(devicePixelRatio||1,1.5),i=a?80:190,c=9,s=new Float32Array(i*6);for(let o=0;o<i;o++){const f=Math.pow(Math.random(),1.6);s.set([(Math.random()-.5)*22,(Math.random()-.5)*c*2,-6+f*10,1.2+Math.random()*3.5*(.4+f),Math.random(),f],o*6)}const l=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,l),e.bufferData(e.ARRAY_BUFFER,s,e.STATIC_DRAW);const h=(o,f,m)=>{const b=e.getAttribLocation(n,o);e.enableVertexAttribArray(b),e.vertexAttribPointer(b,f,e.FLOAT,!1,24,m*4)};h("aPos",3,0),h("aSize",1,3),h("aSeed",1,4),h("aDepth",1,5),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE),e.clearColor(0,0,0,0),e.uniform1f(r.uPx,u),e.uniform1f(r.uH,c);let A=0,v=0,p=0,d=0;const g=o=>{A=o.clientX/innerWidth-.5,v=-(o.clientY/innerHeight-.5)};a||addEventListener("pointermove",g,{passive:!0});let S=0,x=!1,w=performance.now(),P=0;const M=o=>{S=requestAnimationFrame(M);const f=Math.min(.05,(o-w)/1e3);if(w=o,x||document.hidden)return;P+=f;const m=1-Math.pow(.04,f);p+=(A-p)*m,d+=(v-d)*m,E(t,innerWidth,innerHeight,u)&&e.viewport(0,0,t.width,t.height),e.uniform1f(r.uAspect,innerWidth/innerHeight),e.uniform1f(r.uTime,P),e.uniform1f(r.uScroll,scrollY/innerHeight*1.2),e.uniform2f(r.uMouse,p,d),e.clear(e.COLOR_BUFFER_BIT),e.drawArrays(e.POINTS,0,i)};return S=requestAnimationFrame(M),{pause:o=>{x=o},dispose:()=>{cancelAnimationFrame(S),removeEventListener("pointermove",g),e.deleteBuffer(l),e.deleteProgram(n)}}}export{H as createAtmosphere};
