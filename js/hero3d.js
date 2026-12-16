// Hero 3D: rotating bust whose expression lines (forehead, glabella, crow's feet)
// fade as the page scrolls. Skin, hair, brows, lips, eyes and wrinkles are procedural
// (no textures): everything is computed from the bust-space position in millimetres.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

// Shared by vertex and fragment stages: where the (slicked-back) hair grows.
const HAIR = /* glsl */ `
const vec3 HC = vec3(0.0, 700.0, 45.0);
float hairline(float a){
  float y = 744.0 - 16.0 * pow(smoothstep(0.0, 0.8, a), 1.5);   // rounded front arch
  y = mix(y, 688.0, smoothstep(0.72, 1.28, a));                    // temple -> short sideburn
  y = mix(y, 692.0, smoothstep(1.28, 1.42, a));                    // over the ear
  y = mix(y, 652.0, smoothstep(1.78, 2.2, a));                     // behind the ear
  y = mix(y, 622.0, smoothstep(2.2, 2.95, a));                     // nape
  return y;
}
float hairField(vec3 p){
  vec3 d = p - HC;
  float a = abs(atan(d.x, d.z));
  float n = snoise(p * 0.06) * 1.6 + snoise(p * 0.22) * 0.45;
  return p.y + n - hairline(a);
}`;

const SKIN_FRAG = /* glsl */ `
uniform float uWrinkle;
uniform float uGlow;
uniform vec3 uSkin, uLip, uHair, uBrow, uBlush;
varying vec3 vBust;
varying float vAO;

float crease(float d, float w){ return exp(-(d*d)/(w*w)); }
float gHairStrand = 0.0;
varying vec3 vHairT;
vec3 kajiya(vec3 T, vec3 N, vec3 V, vec3 L, vec3 lc){
  float nl = clamp(dot(N, L), 0.0, 1.0);
  vec3 H = normalize(L + V);
  vec3 T1 = normalize(T + N * 0.08);
  vec3 T2 = normalize(T - N * 0.18);
  float th1 = dot(T1, H), th2 = dot(T2, H);
  float s1 = pow(sqrt(max(1.0 - th1 * th1, 0.0)), 110.0);
  float s2 = pow(sqrt(max(1.0 - th2 * th2, 0.0)), 28.0);
  return lc * nl * (s1 * 0.07 + s2 * 0.05 * vec3(0.95, 0.7, 0.45));
}

float lipMask(vec3 p, out float upper){
  upper = 0.0;
  if (p.z < 120.0 || abs(p.x) > 24.0 || p.y < 598.0 || p.y > 624.0) return 0.0;
  float x = p.x;
  float yc = 612.8 - 1.6 * pow(x / 21.5, 2.0);
  float k = max(1.0 - pow(x / 22.0, 2.0), 0.0);
  float top = yc + 6.2 * pow(k, 0.5) - 0.9 * exp(-pow(x / 2.6, 2.0)) + 0.45 * exp(-pow((abs(x) - 4.5) / 2.8, 2.0));
  float kb = max(1.0 - pow(x / 20.5, 2.0), 0.0);
  float bot = yc - 11.4 * pow(kb, 0.62);
  upper = smoothstep(yc - 0.3, yc + 0.3, p.y);
  float e = 0.45;
  return smoothstep(top + e, top - e, p.y) * smoothstep(bot - e, bot + e, p.y) * smoothstep(23.0, 20.5, abs(x));
}

float browMask(vec3 p, inout float hh){
  if (p.z < 90.0) return 0.0;
  float ax = abs(p.x);
  float t = (ax - 12.5) / 38.5;
  if (t < -0.15 || t > 1.15) return 0.0;
  float yc = t < 0.64 ? 685.5 + 6.0 * (1.0 - pow((t - 0.64) / 0.64, 2.0))
                      : 691.5 - 5.0 * pow(max(t - 0.64, 0.0) / 0.36, 1.4);
  float w = mix(2.7, 0.9, smoothstep(0.0, 1.0, t));
  float dy = p.y - yc;
  float edgeN = snoise(vec3(ax * 0.9, p.y * 0.9, 2.0)) * 0.35;
  float m = smoothstep(w + 0.7, w - 0.5, abs(dy) + edgeN);
  m *= smoothstep(-0.08, 0.05, t) * smoothstep(1.08, 0.88, t);
  if (m <= 0.0) return 0.0;
  float ang = mix(1.25, 0.32, smoothstep(0.0, 0.35, t)) - 0.45 * smoothstep(0.6, 1.0, t);
  ang -= 0.15 * clamp(dy / w, -1.0, 1.0);
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 q = vec2(ax, p.y);
  float s = dot(q, vec2(-dir.y, dir.x));
  float along = dot(q, dir);
  float f = s * 13.0 + snoise(vec3(s * 2.0, along * 0.8, 4.0)) * 2.5;
  float aa = 1.0 - smoothstep(0.8, 2.2, fwidth(f));
  float hair = mix(0.6, smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(f)), aa);
  hair *= 0.65 + 0.35 * snoise(vec3(s * 6.0, along * 0.7, 9.0));
  float density = mix(0.6, 0.95, smoothstep(0.0, 0.3, t));
  float a = m * clamp(mix(0.4, 1.0, hair) * density, 0.0, 1.0);
  hh += a * 0.03 * hair;
  return a;
}

float hairStrands(vec3 p, out float clump){
  vec3 d = normalize(p - HC);
  vec3 A = normalize(vec3(0.0, 0.25, -1.0));
  vec3 e1 = vec3(1.0, 0.0, 0.0);
  vec3 e2 = normalize(cross(A, e1));
  float lam = atan(dot(d, e2), dot(d, e1));
  float th = acos(clamp(dot(d, A), -1.0, 1.0));
  // Strand noise: stretched along the strands (th), fine across them (lam).
  vec3 sp = vec3(cos(lam), sin(lam), 0.0);
  float c1 = snoise(vec3(sp.xy * 60.0, th * 4.0));
  float c2 = snoise(vec3(sp.xy * 220.0, th * 9.0));
  float c3 = snoise(vec3(sp.xy * 700.0, th * 20.0));
  float aa2 = 1.0 - smoothstep(0.15, 0.6, fwidth(sp.x * 220.0) + fwidth(sp.y * 220.0));
  float aa3 = 1.0 - smoothstep(0.15, 0.6, fwidth(sp.x * 700.0) + fwidth(sp.y * 700.0));
  clump = 0.5 + 0.5 * snoise(p * 0.08 + 5.0);
  return 0.35 * c1 + 0.35 * c2 * aa2 + 0.3 * c3 * aa3;
}

float wrinkles(vec3 p){
  float h = 0.0;
  if (p.z < 70.0) return 0.0;
  float ax = abs(p.x);
  // Horizontal forehead lines (frontalis).
  if (p.y > 696.0 && p.y < 746.0 && ax < 50.0 && p.z > 100.0) {
    float m = smoothstep(48.0, 30.0, ax) * smoothstep(697.0, 702.0, p.y) * smoothstep(745.0, 736.0, p.y);
    for (int k = 0; k < 5; k++) {
      float fk = float(k);
      float yl = 703.0 + fk * 6.6 + 3.2 * pow(p.x / 45.0, 2.0) + snoise(vec3(p.x * 0.045, fk * 3.1, 1.0)) * 1.3;
      float s = 0.65 + 0.35 * snoise(vec3(p.x * 0.06, fk * 7.3, 2.0));
      s *= (k == 4) ? 0.45 : 1.0;
      s *= 1.0 - 0.6 * crease(p.x - (fk - 2.0) * 7.0, 4.0) * step(0.5, mod(fk, 2.0));
      float dy = p.y - yl;
      h -= m * s * (0.42 * crease(dy, 0.55) + 0.12 * crease(dy, 1.9));
    }
  }
  // Vertical frown lines between the brows ("11", corrugator) and procerus line.
  if (p.y > 674.0 && p.y < 700.0 && ax < 12.0 && p.z > 110.0) {
    float m = smoothstep(677.0, 682.0, p.y) * smoothstep(699.0, 692.0, p.y);
    float xl = 4.6 + (p.y - 682.0) * 0.12 + snoise(vec3(p.y * 0.12, sign(p.x), 3.0)) * 0.4;
    h -= m * (0.5 * crease(ax - xl, 0.5) + 0.12 * crease(ax - xl, 1.6));
    h -= 0.22 * crease(p.y - 678.0, 0.6) * smoothstep(8.0, 3.0, ax);
  }
  // Crow's feet (orbicularis oculi), radiating from the outer canthus.
  if (ax > 40.0 && ax < 62.0 && p.y > 660.0 && p.y < 690.0) {
    vec2 v = vec2(ax, p.y) - vec2(43.8, 674.5);
    float r = length(v);
    float m = smoothstep(2.5, 5.0, r) * smoothstep(15.0, 9.0, r) * step(0.0, v.x);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float th = -0.65 + fi * 0.33 + snoise(vec3(fi, 5.0, 1.0)) * 0.08;
      vec2 dir = vec2(cos(th), sin(th));
      float along = dot(v, dir);
      float perp = -v.x * dir.y + v.y * dir.x;
      perp += 0.012 * along * along * sign(th + 0.1);
      float len = 10.0 + 3.0 * snoise(vec3(fi, 9.0, 2.0));
      float s = smoothstep(2.0, 4.0, along) * smoothstep(len, len - 4.0, along);
      h -= m * s * (0.5 * crease(perp, 0.45) + 0.12 * crease(perp, 1.4));
    }
  }
  return h;
}

void skinProc(vec3 p, out vec3 albedo, out float rough, out float hh, out float hairM){
  float lowN = snoise(p * 0.035) * 0.5 + snoise(p * 0.11) * 0.25;
  vec3 col = uSkin * (1.0 + mix(0.07, 0.035, uGlow) * lowN);
  float cheek = exp(-pow(length((vec2(abs(p.x), p.y) - vec2(46.0, 648.0)) / vec2(16.0, 12.0)), 2.0)) * step(60.0, p.z);
  float nose = exp(-pow(length((p - vec3(0.0, 642.0, 150.0)) / vec3(9.0, 9.0, 12.0)), 2.0));
  float ear = smoothstep(70.0, 82.0, abs(p.x)) * smoothstep(620.0, 635.0, p.y) * smoothstep(690.0, 680.0, p.y) * step(abs(p.z - 40.0), 30.0);
  col = mix(col, uBlush, 0.2 * cheek + 0.14 * nose + 0.25 * ear);
  vec2 lidP = vec2(abs(p.x) - 29.5, p.y - 679.0);
  float lid = exp(-pow(length(lidP / vec2(15.0, 5.0)), 2.0)) * step(95.0, p.z);
  col = mix(col, col * vec3(0.8, 0.68, 0.62), 0.42 * lid);

  float rgh = mix(0.54, 0.42, uGlow);
  hh = snoise(p * 1.6) * 0.012 + snoise(p * 4.0) * 0.004;

  float up;
  float lm = lipMask(p, up);
  vec3 lipc = uLip * mix(1.06, 0.9, up) * (1.0 + 0.06 * snoise(vec3(p.x * 1.6, p.y * 0.25, 1.0)));
  col = mix(col, lipc, lm);
  rgh = mix(rgh, 0.3, lm);
  hh += lm * sin(p.x * 3.2 + snoise(p * 0.6) * 2.0) * 0.01;

  float bm = browMask(p, hh);
  col = mix(col, uBrow, bm);

  float hf = hairField(p);
  hairM = 0.0;
  if (hf > -4.0) {
    float clump;
    float st = hairStrands(p, clump);
    float edge = smoothstep(-3.0, 5.0, hf);
    float wisp = snoise(p * vec3(0.7, 0.2, 0.7)) * 0.7 + snoise(p * 0.15) * 0.3;
    hairM = clamp(edge * (0.8 + 0.4 * wisp) + smoothstep(1.5, 6.0, hf), 0.0, 1.0);
    vec3 hc = uHair * (0.75 + 0.5 * clump) * (1.0 + 0.3 * st);
    col = mix(col, hc, hairM);
    rgh = mix(rgh, 0.58, hairM);
    hh = mix(hh, st * 0.08, hairM);
    gHairStrand = st;
  }

  float wr = wrinkles(p) * uWrinkle;
  hh += wr;
  col *= 1.0 + wr * 0.4;
  albedo = col;
  rough = rgh;
}

vec3 perturbN(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection){
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz));
  vec3 vSigmaY = normalize(dFdy(surf_pos.xyz));
  vec3 vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN);
  vec3 R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`;

function skinMaterial(uniforms) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.5,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#ffc9b0'),
    clearcoat: 0.04,
    clearcoatRoughness: 0.5,
    specularIntensity: 0.6,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aAO;
        varying vec3 vBust;
        varying float vAO;
        varying vec3 vHairT;
        ${NOISE}
        ${HAIR}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 pmm = position * 1000.0;
        float hfv = hairField(pmm);
        float vol = smoothstep(0.0, 22.0, hfv) * mix(3.5, 7.5, smoothstep(10.0, -60.0, pmm.z - HC.z));
        transformed += objectNormal * vol * 0.001;
        vBust = pmm;
        vAO = aAO.r;
        vec3 toBun = normalize(vec3(0.0, 722.0, -62.0) - pmm);
        vec3 tB = toBun - objectNormal * dot(toBun, objectNormal);
        vHairT = normalize(normalMatrix * (length(tB) > 1e-4 ? normalize(tB) : vec3(0.0, 1.0, 0.0)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE}
        ${HAIR}
        ${SKIN_FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sAlb; float sRough; float sH; float sHair;
        skinProc(vBust, sAlb, sRough, sH, sHair);
        diffuseColor.rgb = sAlb;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = sRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hM = sH * 0.001;
        normal = perturbN(-vViewPosition, normal, vec2(dFdx(hM), dFdy(hM)), faceDirection);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.sheenColor *= 1.0 - sHair * 0.9;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if (sHair > 0.01) {
          vec3 hT = normalize(vHairT);
          vec3 hV = normalize(vViewPosition);
          vec3 hs = vec3(0.0);
          #pragma unroll_loop_start
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            hs += kajiya(hT, normal, hV, directionalLights[i].direction, directionalLights[i].color);
          }
          #pragma unroll_loop_end
          reflectedLight.directSpecular += hs * sHair * (0.75 + 0.5 * gHairStrand);
        }
        #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float aoV = mix(1.0, smoothstep(0.05, 0.95, vAO), 0.9);
        reflectedLight.indirectDiffuse *= aoV;
        reflectedLight.indirectSpecular *= aoV;
        reflectedLight.directDiffuse *= mix(1.0, aoV, 0.55);
        reflectedLight.directSpecular *= mix(1.0, aoV, 0.7);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float fadeB = smoothstep(486.0, 560.0, vBust.y);
        gl_FragColor = vec4(gl_FragColor.rgb * fadeB, fadeB);`);
  };
  mat.customProgramCacheKey = () => 'skin-v3';
  return mat;
}

function eyeMaterial(center, radius) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 0.8,
  });
  const u = {
    uEyeC: { value: center.clone().multiplyScalar(1000) },
    uGaze: { value: new THREE.Vector3(0, -0.1, 1).normalize() },
    uIrisIn: { value: new THREE.Color('#7a4f26') },
    uIrisOut: { value: new THREE.Color('#3b2414') },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aAO; varying vec3 vBust; varying float vAO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBust = position * 1000.0; vAO = aAO.r;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE}
        uniform vec3 uEyeC, uGaze, uIrisIn, uIrisOut;
        varying vec3 vBust; varying float vAO;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 ed = normalize(vBust - uEyeC);
        float ang = acos(clamp(dot(ed, uGaze), -1.0, 1.0));
        float r = ang / 0.42;
        vec3 ex = normalize(cross(vec3(0.0, 1.0, 0.0), uGaze));
        vec3 ey = cross(uGaze, ex);
        float phi = atan(dot(ed, ey), dot(ed, ex));
        vec3 col = vec3(0.86, 0.82, 0.79);
        col = mix(col, vec3(0.8, 0.62, 0.6), smoothstep(0.9, 1.6, ang) * 0.35);
        float fib = snoise(vec3(cos(phi) * 6.0, sin(phi) * 6.0, r * 3.0)) * 0.5
                  + snoise(vec3(cos(phi) * 22.0, sin(phi) * 22.0, r * 2.0)) * 0.5;
        vec3 iris = mix(uIrisIn, uIrisOut, smoothstep(0.25, 0.95, r)) * (0.75 + 0.45 * fib);
        iris *= mix(1.0, 0.3, smoothstep(0.8, 1.0, r));
        col = mix(col, iris, smoothstep(1.03, 0.97, r));
        col = mix(col, vec3(0.008), smoothstep(0.38, 0.33, r));
        diffuseColor.rgb = col;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float aoE = mix(0.5, 1.0, smoothstep(0.0, 0.6, vAO));
        reflectedLight.indirectDiffuse *= aoE;
        reflectedLight.directDiffuse *= aoE;
        reflectedLight.indirectSpecular *= aoE;`);
  };
  mat.customProgramCacheKey = () => 'eye-v1';
  return mat;
}

const BUN_R = 0.0165, BUN_TUBE = 0.0125, BUN_TWIST = 3.0;

function bunMaterial(uniforms) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.62, specularIntensity: 0.4 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHair = uniforms.uHair;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec2 vTUv; varying vec3 vBunT;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTUv = uv;
        float U = uv.x * 6.2831853, V = uv.y * 6.2831853;
        float R = ${BUN_R.toFixed(5)}, r = ${BUN_TUBE.toFixed(5)};
        vec3 dU = vec3(-(R + r * cos(V)) * sin(U), (R + r * cos(V)) * cos(U), 0.0);
        vec3 dV = vec3(-r * sin(V) * cos(U), -r * sin(V) * sin(U), r * cos(V));
        vBunT = normalize(normalMatrix * normalize(dU - ${BUN_TWIST.toFixed(1)} * dV));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE}
        uniform vec3 uHair; varying vec2 vTUv; varying vec3 vBunT;
        float gSt = 0.0;
        vec3 perturbB(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd){
          vec3 sx = normalize(dFdx(surf_pos)); vec3 sy = normalize(dFdy(surf_pos));
          vec3 R1 = cross(sy, surf_norm); vec3 R2 = cross(surf_norm, sx);
          float det = dot(sx, R1) * fd;
          return normalize(abs(det) * surf_norm - sign(det) * (dHdxy.x * R1 + dHdxy.y * R2));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ph = (vTUv.y + ${BUN_TWIST.toFixed(1)} * vTUv.x) * 6.2831853;
        vec2 cs = vec2(cos(ph), sin(ph));
        float along = vTUv.x * 6.2831853;
        float c1 = snoise(vec3(cs * 4.0, along * 0.8));
        float c2 = snoise(vec3(cs * 18.0, along * 2.5));
        float c3 = snoise(vec3(cs * 60.0, along * 6.0));
        float aaB = 1.0 - smoothstep(0.15, 0.6, fwidth(cs.x * 60.0) + fwidth(cs.y * 60.0));
        float st = 0.4 * c2 + 0.3 * c3 * aaB;
        gSt = st;
        float groove = 0.5 + 0.5 * cos(ph * 2.0);
        diffuseColor.rgb = uHair * (0.75 + 0.35 * c1) * (1.0 + 0.3 * st) * mix(0.75, 1.05, groove);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hb = (st * 0.06 + groove * 0.6) * 0.001;
        normal = perturbB(-vViewPosition, normal, vec2(dFdx(hb), dFdy(hb)), faceDirection);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        vec3 bT = normalize(vBunT); vec3 bV = normalize(vViewPosition); vec3 bs = vec3(0.0);
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
          {vec3 L = directionalLights[i].direction; vec3 H = normalize(L + bV);
          float th = dot(normalize(bT + normal * 0.08), H);
          bs += directionalLights[i].color * clamp(dot(normal, L), 0.0, 1.0) * pow(sqrt(max(1.0 - th * th, 0.0)), 80.0) * 0.07;}
        }
        #pragma unroll_loop_end
        reflectedLight.directSpecular += bs * (0.7 + 0.6 * gSt);
        #endif`);
  };
  mat.customProgramCacheKey = () => 'bun-v4';
  return mat;
}

/** Points where botulinum toxin is typically applied, in bust millimetres (x, y). */
const INJECTION_POINTS = [
  [0, 721], [-13, 717], [13, 717], [-27, 714], [27, 714],
  [0, 683], [-8, 688], [8, 688], [-15, 692], [15, 692],
  [-50, 679], [50, 679], [-52, 672], [52, 672], [-50, 665], [50, 665],
];

export async function createHero(container, { modelUrl, onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 10);
  const target = new THREE.Vector3(0, 0.662, 0.04);
  camera.position.set(0, 0.695, 1.2);
  camera.lookAt(target);

  const key = new THREE.DirectionalLight('#fff3e8', 2.1);
  key.position.set(-0.6, 0.5, 1.0);
  const fill = new THREE.DirectionalLight('#e6ecff', 0.5);
  fill.position.set(1, 0.15, 0.7);
  const front = new THREE.DirectionalLight('#ffffff', 0.55);
  front.position.set(0, 0.05, 1);
  scene.add(front);
  const rimL = new THREE.DirectionalLight('#f7d27a', 3.2);
  rimL.position.set(-1.1, 0.5, -0.9);
  const rimR = new THREE.DirectionalLight('#e8b960', 2.6);
  rimR.position.set(1.1, 0.35, -0.8);
  scene.add(key, fill, rimL, rimR);

  const uniforms = {
    uWrinkle: { value: 1 },
    uGlow: { value: 0 },
    uSkin: { value: new THREE.Color('#c8a088') },
    uLip: { value: new THREE.Color('#a85c5c') },
    uHair: { value: new THREE.Color('#1e120c') },
    uBrow: { value: new THREE.Color('#2f2019') },
    uBlush: { value: new THREE.Color('#c97a6c') },
  };

  const pivot = new THREE.Group(); // rotates around the vertical axis of the head
  pivot.position.set(0, 0, 0.045);
  scene.add(pivot);
  const bust = new THREE.Group();
  bust.position.set(0, 0, -0.045);
  pivot.add(bust);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(modelUrl);
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let skin = null;
  for (const m of meshes) {
    // Dequantize into bust space (metres) so shaders can work in millimetres.
    const g = m.geometry;
    for (const name of ['position', 'normal']) {
      const a = g.getAttribute(name);
      const arr = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) { arr[i * 3] = a.getX(i); arr[i * 3 + 1] = a.getY(i); arr[i * 3 + 2] = a.getZ(i); }
      g.setAttribute(name, new THREE.BufferAttribute(arr, 3));
    }
    g.applyMatrix4(m.matrixWorld);
    const col = g.getAttribute('color');
    if (col) {
      const arr = new Float32Array(col.count * 4);
      for (let i = 0; i < col.count; i++) { arr[i * 4] = col.getX(i); arr[i * 4 + 1] = col.getY(i); arr[i * 4 + 2] = col.getZ(i); arr[i * 4 + 3] = 1; }
      g.setAttribute('aAO', new THREE.BufferAttribute(arr, 4));
      g.deleteAttribute('color');
    } else {
      g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 4).fill(1), 4));
    }
    g.deleteAttribute('uv');
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const name = (m.name || '') + ' ' + (m.parent?.name || '');
    let mat;
    if (/lash/i.test(name)) {
      mat = new THREE.MeshStandardMaterial({ color: '#140d0a', roughness: 0.7, side: THREE.DoubleSide });
    } else if (/eye/i.test(name)) {
      const c = g.boundingBox.getCenter(new THREE.Vector3());
      mat = eyeMaterial(c);
    } else {
      mat = skinMaterial(uniforms);
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = /lash/i.test(name) ? 'lashes' : /eye/i.test(name) ? 'eye' : 'skin';
    if (mesh.name === 'skin') skin = mesh;
    bust.add(mesh);
  }

  // Twisted "donut" bun at the back of the head.
  const bun = new THREE.Mesh(new THREE.TorusGeometry(BUN_R, BUN_TUBE, 48, 128), bunMaterial(uniforms));
  bun.position.set(0, 0.714, -0.0515);
  bun.rotation.set(-0.45, 0, 0);
  bun.scale.set(1, 0.92, 0.85);
  bun.name = 'bun';
  bust.add(bun);

  // Injection markers, projected onto the skin from the front.
  const ray = new THREE.Raycaster();
  const markerGeo = new THREE.BufferGeometry();
  const mPos = [];
  const mNrm = [];
  for (const [x, y] of INJECTION_POINTS) {
    const ox = x / 1000, oy = y / 1000;
    const dir = new THREE.Vector3(0, 0, -1);
    const origin = new THREE.Vector3(ox, oy, 0.045).addScaledVector(dir, -0.3);
    ray.set(origin, dir);
    const hit = ray.intersectObject(skin, false)[0];
    if (hit) {
      const n = hit.face.normal;
      mPos.push(hit.point.x + n.x * 0.0008, hit.point.y + n.y * 0.0008, hit.point.z + n.z * 0.0008);
      mNrm.push(n.x, n.y, n.z);
    }
  }
  markerGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
  markerGeo.setAttribute('aN', new THREE.Float32BufferAttribute(mNrm, 3));
  const markerMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    // Premultiplied additive: colour and alpha both add, so the transparent canvas stays clean.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 }, uSize: { value: 22 } },
    vertexShader: `uniform float uSize; uniform float uTime; varying float vPh; varying float vFace; attribute vec3 aN;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        vFace = smoothstep(0.15, 0.55, dot(normalize(normalMatrix * aN), normalize(-mv.xyz)));
        vPh = fract(position.x * 731.0 + position.y * 517.0);
        gl_PointSize = uSize * (0.85 + 0.15 * sin(uTime * 3.0 + vPh * 6.28)) * (1.0 / -mv.z); }`,
    fragmentShader: `uniform float uOpacity; varying float vPh; varying float vFace;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float core = smoothstep(0.12, 0.0, d); float halo = smoothstep(0.5, 0.0, d) * 0.45;
        vec3 col = mix(vec3(0.97, 0.78, 0.4), vec3(1.0, 0.95, 0.85), core);
        vec3 oc = col * (core + halo) * uOpacity * vFace;
        gl_FragColor = vec4(oc, max(oc.r, max(oc.g, oc.b))); }`,
  });
  const markers = new THREE.Points(markerGeo, markerMat);
  markers.renderOrder = 2;
  markers.name = 'markers';
  bust.add(markers);

  // --- state & animation ---------------------------------------------------
  const state = { debugYaw: null, debugWrinkle: null, progress: 0, shown: 0, drag: 0, dragTarget: 0, dragging: false, lastX: 0, visible: true, offset: 0 };
  const clock = new THREE.Timer();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px';
    renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h;
    // Wide screens: push the bust to the right, leaving room for the headline.
    // Narrow screens: lift it so the copy fits underneath.
    const narrow = w <= 980;
    const shiftX = narrow ? 0 : -w * state.offset;
    const shiftY = narrow ? h * 0.16 : 0;
    camera.setViewOffset(w, h, shiftX, shiftY, w, h);
    camera.fov = w / h < 0.8 ? 33 : 24;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const el = renderer.domElement;
  el.style.touchAction = 'pan-y';
  el.addEventListener('pointerdown', (e) => { state.dragging = true; state.lastX = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    state.dragTarget += (e.clientX - state.lastX) * 0.008;
    state.lastX = e.clientX;
  });
  const end = () => { state.dragging = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  const io = new IntersectionObserver(([en]) => { state.visible = en.isIntersecting; }, { threshold: 0 });
  io.observe(container);

  function frame() {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsed();
    if (!state.visible) return;
    state.shown += (state.progress - state.shown) * (1 - Math.exp(-dt * 6));
    if (!state.dragging) state.dragTarget *= Math.exp(-dt * 1.2);
    state.drag += (state.dragTarget - state.drag) * (1 - Math.exp(-dt * 10));
    const p = state.shown;
    const sway = reduceMotion ? 0 : Math.sin(t * 0.45) * 0.16 * (1 - Math.min(p * 6, 1)) + Math.sin(t * 0.3) * 0.04;
    // Negative yaw: the face turns towards the headline (left) first.
    pivot.rotation.y = state.debugYaw ?? (-p * Math.PI * 2 + sway + state.drag);
    pivot.rotation.x = Math.sin(t * 0.37) * (reduceMotion ? 0 : 0.015);
    const w = 1 - THREE.MathUtils.smoothstep(p, 0.18, 0.82);
    uniforms.uWrinkle.value = state.debugWrinkle ?? w;
    uniforms.uGlow.value = 1 - uniforms.uWrinkle.value;
    // Gold application points: appear, pulse, then fade as the result settles.
    const mk = THREE.MathUtils.smoothstep(p, 0.04, 0.16) * (1 - THREE.MathUtils.smoothstep(p, 0.55, 0.78));
    markerMat.uniforms.uOpacity.value = mk;
    markerMat.uniforms.uTime.value = t;
    markerMat.uniforms.uSize.value = 26 * renderer.getPixelRatio() * (container.clientHeight / 900);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);
  resize();
  renderer.compile(scene, camera);
  onReady?.();

  return {
    setProgress(p) { state.progress = THREE.MathUtils.clamp(p, 0, 1); },
    setOffset(f) { state.offset = f; resize(); },
    debug(yaw, wrinkle) { state.debugYaw = yaw; state.debugWrinkle = wrinkle; },
    renderNow() { state.shown = state.progress; frame(); },
    get uniforms() { return uniforms; },
    get pivot() { return pivot; },
    dispose() { renderer.setAnimationLoop(null); ro.disconnect(); io.disconnect(); renderer.dispose(); },
  };
}
