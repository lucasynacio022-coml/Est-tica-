// Retrato 3D (2.5D) com profundidade real: a foto é projetada sobre uma malha
// deslocada por um mapa de profundidade gerado a partir de landmarks faciais.
// WebGL2 puro, sem bibliotecas. Quatro fotos (antes → resultado final) são
// misturadas no shader conforme a rolagem.

const VS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uDepth;
uniform ivec2 uGrid;
uniform float uAspect, uDepthAmp, uPivot, uYaw, uPitch;
uniform mat4 uProj, uView;
out vec2 vUv;
out vec3 vN, vN0;
float dAt(ivec2 t) {
  t = clamp(t, ivec2(0), uGrid - 1);
  vec3 c = texelFetch(uDepth, t, 0).rgb;
  return (c.r * 255.0 * 256.0 + c.g * 255.0) / 65535.0;
}
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }
void main() {
  ivec2 t = ivec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x);
  vUv = (vec2(t) + 0.5) / vec2(uGrid);
  float d = dAt(t);
  vec3 p = vec3((vUv.x - 0.5) * uAspect, 0.5 - vUv.y, d * uDepthAmp - uPivot);
  float sx = 2.0 * uAspect / float(uGrid.x), sy = 2.0 / float(uGrid.y);
  float dzdx = (dAt(t + ivec2(1, 0)) - dAt(t - ivec2(1, 0))) * uDepthAmp / sx;
  float dzdy = (dAt(t - ivec2(0, 1)) - dAt(t + ivec2(0, 1))) * uDepthAmp / sy;
  vN0 = normalize(vec3(-dzdx, -dzdy, 1.0));
  mat3 R = rotX(uPitch) * rotY(uYaw);
  vN = R * vN0;
  gl_Position = uProj * uView * vec4(R * p, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uT0, uT1, uT2, uT3;
uniform float uStage, uGlow;
in vec2 vUv;
in vec3 vN, vN0;
out vec4 o;
void main() {
  vec3 c = texture(uT0, vUv).rgb * clamp(1.0 - abs(uStage), 0.0, 1.0)
         + texture(uT1, vUv).rgb * clamp(1.0 - abs(uStage - 1.0), 0.0, 1.0)
         + texture(uT2, vUv).rgb * clamp(1.0 - abs(uStage - 2.0), 0.0, 1.0)
         + texture(uT3, vUv).rgb * clamp(1.0 - abs(uStage - 3.0), 0.0, 1.0);
  // Re-iluminação relativa: a foto fica intacta de frente e ganha volume ao girar.
  vec3 L = normalize(vec3(-0.45, 0.35, 0.82));
  vec3 n = normalize(vN), n0 = normalize(vN0);
  float f0 = 0.5 + 0.5 * max(dot(n0, L), 0.0);
  float f1 = 0.5 + 0.5 * max(dot(n, L), 0.0);
  c *= clamp(mix(1.0, f1 / f0, 0.75), 0.72, 1.3);
  // Brilho suave de pele saudável (cresce no resultado final).
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  c += uGlow * 0.06 * pow(max(dot(n, H), 0.0), 18.0) * vec3(1.0, 0.92, 0.86);
  o = vec4(c, 1.0);
}`;

const PVS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uDepth;
uniform ivec2 uGrid;
uniform float uAspect, uDepthAmp, uPivot, uYaw, uPitch, uSize, uTime;
uniform mat4 uProj, uView;
uniform vec2 uPts[16];
uniform float uAlpha;
out float vA;
float dAt(ivec2 t) {
  t = clamp(t, ivec2(0), uGrid - 1);
  vec3 c = texelFetch(uDepth, t, 0).rgb;
  return (c.r * 255.0 * 256.0 + c.g * 255.0) / 65535.0;
}
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }
void main() {
  vec2 uv = uPts[gl_VertexID];
  float d = dAt(ivec2(uv * vec2(uGrid)));
  vec3 p = vec3((uv.x - 0.5) * uAspect, 0.5 - uv.y, d * uDepthAmp - uPivot + 0.004);
  gl_Position = uProj * uView * vec4(rotX(uPitch) * rotY(uYaw) * p, 1.0);
  float k = float(gl_VertexID);
  float a = clamp(uAlpha * 1.6 - fract(k * 0.137) * 0.6, 0.0, 1.0);
  float pulse = 0.82 + 0.18 * sin(uTime * 3.2 + k * 1.7);
  vA = a;
  gl_PointSize = uSize * pulse * (0.6 + 0.4 * a);
}`;

const PFS = `#version 300 es
precision highp float;
in float vA;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0) discard;
  float core = smoothstep(0.16, 0.0, r);
  float halo = exp(-r * 4.0) * 0.55;
  float ring = smoothstep(0.05, 0.0, abs(r - 0.62)) * 0.35;
  vec3 col = mix(vec3(0.93, 0.74, 0.58), vec3(1.0, 0.97, 0.92), core);
  float a = (core + halo + ring) * vA;
  o = vec4(col * a, a * 0.9);
}`;

function sh(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function prog(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`Falha ao carregar ${src}`));
    im.src = src;
  });
}
function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEG = Math.PI / 180;

export async function createFace(canvas, { base = 'assets/face/', points = [] } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 indisponível');

  const [depthImg, ...stages] = await Promise.all([
    loadImage(`${base}depth.png`),
    ...[0, 1, 2, 3].map((i) => loadImage(`${base}stage-${i}.webp`)),
  ]);

  const GW = depthImg.naturalWidth, GH = depthImg.naturalHeight;
  const aspect = stages[0].naturalWidth / stages[0].naturalHeight;

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const depthTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depthTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, depthImg);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
  const texs = stages.map((im) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  });

  // Índices da malha (um vértice por texel do mapa de profundidade).
  const idx = new Uint32Array((GW - 1) * (GH - 1) * 6);
  let k = 0;
  for (let y = 0; y < GH - 1; y++) {
    for (let x = 0; x < GW - 1; x++) {
      const a = y * GW + x, b = a + 1, c = a + GW, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b;
      idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const pvao = gl.createVertexArray();

  const face = prog(gl, VS, FS);
  const dots = prog(gl, PVS, PFS);
  const pts = new Float32Array(32);
  points.slice(0, 16).forEach(([u, v], i) => { pts[i * 2] = u; pts[i * 2 + 1] = v; });
  const nPts = Math.min(points.length, 16);

  const depthAmp = aspect * 0.62; // profundidade da cabeça ≈ largura do rosto
  const pivot = depthAmp * 0.42;
  const fov = 20 * DEG;

  const st = {
    progress: 0,
    stage: 0, stageT: 0,
    yaw: 0, yawT: 0, pitch: 0, pitchT: 0,
    drag: 0, dragT: 0,
    hoverX: 0, hoverY: 0,
    dots: 0, dotsT: 0,
    glow: 0, glowT: 0,
    focus: { x: 0.5, y: 0.56, w: 0.86 },
  };

  let W = 1, H = 1, dpr = 1, raf = 0, last = performance.now(), running = false, t0 = performance.now();
  let proj, view;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(canvas.clientWidth * dpr));
    H = Math.max(1, Math.round(canvas.clientHeight * dpr));
    canvas.width = W; canvas.height = H;
    const ca = W / H;
    // Enquadramento "cover": mostra a largura escolhida, limitado pela altura da foto.
    let hw = (st.focus.w * aspect) / 2;
    let hh = hw / ca;
    const maxH = Math.min(st.focus.y, 1 - st.focus.y) - 0.012;
    if (hh > maxH) { hh = maxH; hw = hh * ca; }
    const zFront = depthAmp * 0.75 - pivot;
    const dist = hh / Math.tan(fov / 2) + zFront;
    proj = perspective(fov, ca, 0.05, 20);
    const cx = (st.focus.x - 0.5) * aspect, cy = 0.5 - st.focus.y;
    view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -cx, -cy, -dist, 0]);
    view[15] = 1;
    kick();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const e = (rate) => 1 - Math.exp(-rate * dt);
    st.dragT *= 1 - e(st.dragging ? 0 : 3.2);
    st.drag += (st.dragT - st.drag) * e(14);
    st.stage += (st.stageT - st.stage) * e(7);
    st.yaw += (st.yawT + st.drag + st.hoverX * 5 * DEG - st.yaw) * e(5);
    st.pitch += (st.pitchT + st.hoverY * 3.5 * DEG - st.pitch) * e(5);
    st.dots += (st.dotsT - st.dots) * e(6);
    st.glow += (st.glowT - st.glow) * e(4);

    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    gl.useProgram(face.p);
    const U = face.u;
    gl.uniform1i(U.uDepth, 0);
    [U.uT0, U.uT1, U.uT2, U.uT3].forEach((u, i) => gl.uniform1i(u, i + 1));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depthTex);
    texs.forEach((t, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    setCommon(U);
    gl.uniform1f(U.uStage, st.stage);
    gl.uniform1f(U.uGlow, st.glow);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);

    if (st.dots > 0.004 && nPts) {
      gl.useProgram(dots.p);
      const P = dots.u;
      gl.uniform1i(P.uDepth, 0);
      setCommon(P);
      gl.uniform2fv(P.uPts, pts);
      gl.uniform1f(P.uAlpha, st.dots);
      gl.uniform1f(P.uTime, (now - t0) / 1000);
      gl.uniform1f(P.uSize, Math.max(14, Math.min(W, H) * 0.05));
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(pvao);
      gl.drawArrays(gl.POINTS, 0, nPts);
    }

    const busy = st.dragging || st.dots > 0.004 ||
      Math.abs(st.stageT - st.stage) > 1e-4 || Math.abs(st.yawT + st.drag + st.hoverX * 5 * DEG - st.yaw) > 1e-4 ||
      Math.abs(st.pitchT + st.hoverY * 3.5 * DEG - st.pitch) > 1e-4 || Math.abs(st.dragT) > 1e-4 || Math.abs(st.glowT - st.glow) > 1e-4;
    if (busy) raf = requestAnimationFrame(frame);
    else running = false;
  }

  function setCommon(U) {
    gl.uniform2i(U.uGrid, GW, GH);
    gl.uniform1f(U.uAspect, aspect);
    gl.uniform1f(U.uDepthAmp, depthAmp);
    gl.uniform1f(U.uPivot, pivot);
    gl.uniform1f(U.uYaw, st.yaw);
    gl.uniform1f(U.uPitch, st.pitch);
    gl.uniformMatrix4fv(U.uProj, false, proj);
    gl.uniformMatrix4fv(U.uView, false, view);
  }

  function kick() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // Arrastar para girar.
  let sx = 0, base0 = 0;
  canvas.addEventListener('pointerdown', (e) => {
    st.dragging = true; sx = e.clientX; base0 = st.dragT;
    canvas.setPointerCapture(e.pointerId);
    kick();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (st.dragging) {
      st.dragT = clamp(base0 + ((e.clientX - sx) / canvas.clientWidth) * 70 * DEG, -20 * DEG, 20 * DEG);
      kick();
    } else if (e.pointerType === 'mouse') {
      const r = canvas.getBoundingClientRect();
      st.hoverX = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      st.hoverY = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      kick();
    }
  });
  const end = () => { st.dragging = false; kick(); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { st.hoverX = 0; st.hoverY = 0; kick(); });

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  return {
    /** stage: 0..3 (antes → final), yaw/pitch em graus, dots 0..1, glow 0..1 */
    set({ stage, yaw, pitch, dots, glow }) {
      if (stage !== undefined) st.stageT = stage;
      if (yaw !== undefined) st.yawT = yaw * DEG;
      if (pitch !== undefined) st.pitchT = pitch * DEG;
      if (dots !== undefined) st.dotsT = dots;
      if (glow !== undefined) st.glowT = glow;
      kick();
    },
    jump() { st.stage = st.stageT; st.yaw = st.yawT; st.pitch = st.pitchT; st.dots = st.dotsT; st.glow = st.glowT; kick(); },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); },
  };
}
