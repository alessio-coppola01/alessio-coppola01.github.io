/* Tiny raw-WebGL helpers: the hero reel and the particle atmosphere don't need a 3D engine,
   so they run on plain WebGL (a few KB) instead of loading three.js on first paint. */

export function getGL(canvas: HTMLCanvasElement, opts: WebGLContextAttributes): WebGLRenderingContext | null {
  try {
    return (canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts)) as WebGLRenderingContext | null;
  } catch { return null; }
}

export function program(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram | null {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram()!;
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
  return p;
}

export function uniforms(gl: WebGLRenderingContext, p: WebGLProgram, names: string[]) {
  const u: Record<string, WebGLUniformLocation | null> = {};
  names.forEach((n) => (u[n] = gl.getUniformLocation(p, n)));
  return u;
}

/** Resize the drawing buffer to the element's CSS size × capped DPR. Returns true if it changed. */
export function fit(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
  const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
  if (canvas.width === W && canvas.height === H) return false;
  canvas.width = W; canvas.height = H;
  return true;
}
