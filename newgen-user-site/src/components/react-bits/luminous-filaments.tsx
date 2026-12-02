"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";

export type LuminousFilamentsMode = "auto" | "glow" | "ink";

export interface LuminousFilamentsHandle {
  surge: () => void;
}

export interface LuminousFilamentsProps {
  colors?: [string, string];
  backgroundColor?: string;
  mode?: LuminousFilamentsMode;
  fibers?: number;
  lineWidth?: number;
  sheath?: number;
  defocus?: number;
  length?: number;
  spread?: number;
  neck?: number;
  flare?: number;
  originX?: number;
  originY?: number;
  angle?: number;
  twist?: number;
  depth?: number;
  spin?: number;
  sway?: number;
  breathe?: number;
  flowSpeed?: number;
  pulses?: number;
  pulseRate?: number;
  stagger?: number;
  colorFlow?: number;
  reach?: number;
  glow?: number;
  intensity?: number;
  speed?: number;
  interactive?: boolean;
  hoverPulses?: boolean;
  clickSurge?: boolean;
  pulseStrength?: number;
  hoverBoost?: number;
  paused?: boolean;
  quality?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

interface Settings {
  colors: [string, string];
  backgroundColor: string;
  mode: LuminousFilamentsMode;
  fibers: number;
  lineWidth: number;
  sheath: number;
  defocus: number;
  length: number;
  spread: number;
  neck: number;
  flare: number;
  originX: number;
  originY: number;
  angle: number;
  twist: number;
  depth: number;
  spin: number;
  sway: number;
  breathe: number;
  flowSpeed: number;
  pulses: number;
  pulseRate: number;
  stagger: number;
  colorFlow: number;
  reach: number;
  glow: number;
  intensity: number;
  speed: number;
  interactive: boolean;
  hoverPulses: boolean;
  clickSurge: boolean;
  pulseStrength: number;
  hoverBoost: number;
  paused: boolean;
  quality: number;
  reduced: boolean;
}

interface Controller {
  sync: () => void;
  destroy: () => void;
  surge: () => void;
}

const SAMPLES = 180;
const SLOTS = 160;
const RING = SLOTS + 8;
const TAU = Math.PI * 2;

const subscribeToMotion = (notify: () => void) => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

const readMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const wrap = (value: number, size: number) => ((value % size) + size) % size;

let colorContext: CanvasRenderingContext2D | null = null;

const parseColor = (value: string, fallback: [number, number, number]): [number, number, number] => {
  if (!colorContext) colorContext = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!colorContext) return fallback;
  colorContext.fillStyle = "#010203";
  colorContext.fillStyle = value;
  if (String(colorContext.fillStyle) === "#010203" && value.trim().toLowerCase() !== "#010203") return fallback;
  colorContext.clearRect(0, 0, 1, 1);
  colorContext.fillRect(0, 0, 1, 1);
  const pixel = colorContext.getImageData(0, 0, 1, 1).data;
  return [pixel[0] / 255, pixel[1] / 255, pixel[2] / 255];
};

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));

const toOklab = ([r, g, b]: [number, number, number]): [number, number, number] => {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const fiberVertex = `
in vec4 aFiber;
in vec2 aSample;
uniform sampler2D uLight;
uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uTime;
uniform float uSpinPhase;
uniform float uHead;
uniform vec2 uOrigin;
uniform float uAngle;
uniform float uLength;
uniform float uSpread;
uniform float uNeck;
uniform float uFlare;
uniform float uTwist;
uniform float uSway;
uniform float uBreathe;
uniform float uLineWidth;
uniform float uSheath;
uniform float uDefocus;
uniform float uBack;
uniform float uReach;
uniform float uEnergy;
uniform float uInk;
uniform vec3 uLabA;
uniform vec3 uLabB;
out float vDist;
out float vCore;
out float vHalo;
out vec3 vColor;
out float vGain;

vec3 labToLinear(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return max(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ), 0.0);
}

vec3 fiber(float s, vec4 f) {
  float breath = 1.0 + uBreathe * 0.14 * sin(uTime * 0.31 + 1.1) + uBreathe * 0.05 * sin(uTime * 0.73 + f.z * 6.2831853);
  float open = mix(uNeck, uSpread * breath, pow(s, uFlare)) * f.y;
  float azimuth = f.x + uSpinPhase + uTwist * s + 0.05 * s * sin(uTime * 0.21 + f.z * 6.2831853);
  float x = cos(azimuth) * open;
  float z = sin(azimuth) * open;
  x += uSway * (0.07 * pow(s, 1.7) * sin(uTime * 0.33 + 0.6) + 0.02 * sin(3.1415927 * s) * s * sin(uTime * 0.71 + 2.3));
  return vec3(x, -uLength * s, z / max(open, 1e-4));
}

vec2 toScreen(vec2 p) {
  float c = cos(uAngle);
  float s = sin(uAngle);
  return uOrigin + vec2(c * p.x - s * p.y, s * p.x + c * p.y) * uResolution.y;
}

vec4 lightAt(float s, float row) {
  float k = min(uHead - s * ${SLOTS}.0, floor(uHead));
  float k0 = floor(k);
  float f = k - k0;
  int y = int(row + 0.5);
  vec4 a = texelFetch(uLight, ivec2(int(mod(k0, ${RING}.0)), y), 0);
  vec4 b = texelFetch(uLight, ivec2(int(mod(k0 + 1.0, ${RING}.0)), y), 0);
  return mix(a, b, f);
}

void main() {
  float s = aSample.x;
  float delta = 1.0 / ${SAMPLES}.0;
  vec3 p0 = fiber(max(s - delta, 0.0), aFiber);
  vec3 p1 = fiber(s, aFiber);
  vec3 p2 = fiber(min(s + delta, 1.0), aFiber);
  vec2 s0 = toScreen(p0.xy);
  vec2 s1 = toScreen(p1.xy);
  vec2 s2 = toScreen(p2.xy);
  vec2 tangent = normalize(s2 - s0 + vec2(0.0, 1e-5));
  vec2 normal = vec2(-tangent.y, tangent.x);
  float facing = clamp(0.5 + 0.5 * p1.z, 0.0, 1.0);
  float blur = 1.0 + uDefocus * 3.0 * (1.0 - facing) * (1.0 - facing);
  float core = uLineWidth * uPixelRatio * mix(0.45, 1.0, facing) * 0.5 * blur;
  float halo = uSheath * 5.0 * uPixelRatio * mix(0.6, 1.0, facing) * sqrt(blur);
  float reach = max(core * 2.4, halo * 2.2) + 1.5;
  vec2 position2 = s1 + normal * aSample.y * reach;
  vDist = aSample.y * reach;
  vCore = core;
  vHalo = halo;

  vec4 light = lightAt(s, aFiber.w);
  float amount = max(light.x, 0.0);
  float hue = clamp(light.y / max(amount, 1e-3), 0.0, 1.0);
  float heat = clamp(light.z / max(amount, 1e-3), 0.0, 1.0);
  float fade = 1.0 - smoothstep(uReach * 0.5, uReach, s);

  float tone = clamp(hue * 0.8 + s * 0.3, 0.0, 1.0);
  vec3 base = labToLinear(mix(uLabA, uLabB, smoothstep(0.0, 1.0, tone)));
  vec3 glowTint = mix(base, vec3(1.0, 0.95, 1.0), heat * 0.55);
  vec3 inkTint = mix(base, labToLinear(vec3(uLabA.x * 0.6, uLabA.yz * 1.15)), heat * 0.6);
  vColor = mix(glowTint, inkTint, uInk);
  float strand = mix(0.65, 1.0, fract(aFiber.z * 7.13 + 0.31));
  vGain = (0.1 + amount) * fade * strand * mix(uBack, 1.0, facing) * (1.0 + uEnergy * 0.15) / blur;
  gl_Position = vec4(position2 / uResolution * 2.0 - 1.0, 0.0, 1.0);
}
`;

const fiberFragment = `
precision highp float;
uniform float uCore;
uniform float uSheathGain;
in float vDist;
in float vCore;
in float vHalo;
in vec3 vColor;
in float vGain;
out vec4 fragColor;

void main() {
  float sigma = max(vCore, 0.55);
  float d = vDist / sigma;
  float core = exp(-d * d) * min(vCore / 0.55, 1.0);
  float h = vDist / max(vHalo, 0.5);
  float sheath = exp(-h * h) * uSheathGain;
  float energy = (core + sheath) * vGain * uCore;
  fragColor = vec4(vColor * energy, energy);
}
`;

const passVertex = `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const downFragment = `
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec4 a = texture(uSource, vUv + uTexel * vec2(-1.0, -1.0));
  vec4 b = texture(uSource, vUv + uTexel * vec2(1.0, -1.0));
  vec4 c = texture(uSource, vUv + uTexel * vec2(-1.0, 1.0));
  vec4 d = texture(uSource, vUv + uTexel * vec2(1.0, 1.0));
  fragColor = (a + b + c + d) * 0.125 + texture(uSource, vUv) * 0.5;
}
`;

const upFragment = `
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uBase;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec4 sum = texture(uSource, vUv) * 4.0;
  sum += texture(uSource, vUv + uTexel * vec2(-1.0, 0.0)) * 2.0;
  sum += texture(uSource, vUv + uTexel * vec2(1.0, 0.0)) * 2.0;
  sum += texture(uSource, vUv + uTexel * vec2(0.0, -1.0)) * 2.0;
  sum += texture(uSource, vUv + uTexel * vec2(0.0, 1.0)) * 2.0;
  sum += texture(uSource, vUv + uTexel * vec2(-1.0, -1.0));
  sum += texture(uSource, vUv + uTexel * vec2(1.0, -1.0));
  sum += texture(uSource, vUv + uTexel * vec2(-1.0, 1.0));
  sum += texture(uSource, vUv + uTexel * vec2(1.0, 1.0));
  fragColor = texture(uBase, vUv) + sum / 16.0;
}
`;

const compositeFragment = `
precision highp float;
uniform sampler2D uLines;
uniform sampler2D uBloom;
uniform vec3 uBackground;
uniform float uGlow;
uniform float uExposure;
uniform float uMode;
uniform float uGrain;
in vec2 vUv;
out vec4 fragColor;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

void main() {
  vec4 lines = texture(uLines, vUv);
  vec4 bloom = texture(uBloom, vUv);
  vec3 color;
  if (uMode < 0.5) {
    vec3 light = (lines.rgb + bloom.rgb * uGlow) * uExposure;
    vec3 exposed = 1.0 - exp(-light);
    float peak = max(exposed.r, max(exposed.g, exposed.b));
    exposed = mix(exposed, vec3(peak), smoothstep(0.75, 1.0, peak) * 0.35);
    color = uBackground + (1.0 - uBackground) * exposed;
  } else {
    float energy = lines.a + bloom.a * uGlow * 0.2;
    vec3 hue = (lines.rgb + bloom.rgb * uGlow * 0.2) / max(energy, 1e-4);
    float cover = clamp(1.0 - exp(-energy * uExposure * 1.4), 0.0, 0.94);
    color = mix(uBackground, clamp(hue * 0.8, 0.0, 1.0), cover);
  }
  float grain = hash(gl_FragCoord.xy + uGrain * 311.0) - 0.5;
  fragColor = vec4(encode(color) + grain * (1.2 / 255.0), 1.0);
}
`;

interface Bundle {
  count: number;
  azimuth: Float32Array;
  radius: Float32Array;
  seed: Float32Array;
  gap: Float32Array;
  tracked: Uint8Array;
  ring: Float32Array;
  texture: THREE.DataTexture;
  geometry: THREE.BufferGeometry;
}

const buildBundle = (count: number): Bundle => {
  const stride = 6;
  const verts = new Float32Array(count * (SAMPLES + 1) * 2 * stride);
  const indices = new Uint32Array(count * SAMPLES * 6);
  const azimuth = new Float32Array(count);
  const radius = new Float32Array(count);
  const seed = new Float32Array(count);
  let v = 0;
  let n = 0;
  let seedState = 7;
  const random = () => {
    seedState = (seedState * 16807) % 2147483647;
    return seedState / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    azimuth[i] = i * 2.399963 + (random() - 0.5) * 0.25;
    radius[i] = Math.pow(0.03 + 0.97 * ((i * 0.618034 + 0.31) % 1), 0.4);
    seed[i] = random();
    const base = v / stride;
    for (let j = 0; j <= SAMPLES; j++) {
      const s = j / SAMPLES;
      verts.set([azimuth[i], radius[i], seed[i], i, s, -1, azimuth[i], radius[i], seed[i], i, s, 1], v);
      v += stride * 2;
    }
    for (let j = 0; j < SAMPLES; j++) {
      const a = base + j * 2;
      indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], n);
      n += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  const buffer = new THREE.InterleavedBuffer(verts, stride);
  geometry.setAttribute("aFiber", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute("aSample", new THREE.InterleavedBufferAttribute(buffer, 2, 4));
  geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const ring = new Float32Array(RING * count * 4);
  const texture = new THREE.DataTexture(ring, RING, count, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return {
    count,
    azimuth,
    radius,
    seed,
    gap: new Float32Array(count),
    tracked: new Uint8Array(count),
    ring,
    texture,
    geometry,
  };
};

const createFilaments = (root: HTMLDivElement, settingsRef: { current: Settings }): Controller | null => {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.style.pointerEvents = "none";
  root.prepend(canvas);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: "high-performance" });
  } catch {
    canvas.remove();
    return null;
  }
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    canvas.remove();
    return null;
  }
  renderer.autoClear = false;
  const texelType =
    renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float")
      ? THREE.HalfFloatType
      : THREE.UnsignedByteType;

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);

  const fiberMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uLight: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPixelRatio: { value: 1 },
      uTime: { value: 0 },
      uSpinPhase: { value: 0 },
      uHead: { value: 0 },
      uOrigin: { value: new THREE.Vector2() },
      uAngle: { value: 0 },
      uLength: { value: 1 },
      uSpread: { value: 1 },
      uNeck: { value: 0.03 },
      uFlare: { value: 1.3 },
      uTwist: { value: 0.35 },
      uSway: { value: 1 },
      uBreathe: { value: 0.5 },
      uLineWidth: { value: 1.5 },
      uSheath: { value: 0.7 },
      uDefocus: { value: 0.8 },
      uBack: { value: 0.4 },
      uReach: { value: 0.85 },
      uEnergy: { value: 0 },
      uInk: { value: 0 },
      uLabA: { value: new THREE.Vector3() },
      uLabB: { value: new THREE.Vector3() },
      uCore: { value: 0.8 },
      uSheathGain: { value: 0.1 },
    },
    vertexShader: fiberVertex,
    fragmentShader: fiberFragment,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  });

  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: passVertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });

  const downMaterial = pass(downFragment, { uSource: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const upMaterial = pass(upFragment, {
    uSource: { value: null },
    uBase: { value: null },
    uTexel: { value: new THREE.Vector2() },
  });
  const compositeMaterial = pass(compositeFragment, {
    uLines: { value: null },
    uBloom: { value: null },
    uBackground: { value: new THREE.Vector3() },
    uGlow: { value: 0.5 },
    uExposure: { value: 1.5 },
    uMode: { value: 0 },
    uGrain: { value: 0 },
  });

  let bundle: Bundle | null = null;
  const fiberMesh = new THREE.Mesh(new THREE.BufferGeometry(), fiberMaterial);
  fiberMesh.frustumCulled = false;
  const fiberScene = new THREE.Scene();
  fiberScene.add(fiberMesh);
  const quad = new THREE.Mesh(plane, compositeMaterial);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);

  const target = (w: number, h: number) =>
    new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: texelType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });

  let lineTarget: THREE.WebGLRenderTarget | null = null;
  let downTargets: THREE.WebGLRenderTarget[] = [];
  let upTargets: THREE.WebGLRenderTarget[] = [];

  let destroyed = false;
  let raf = 0;
  let last = 0;
  let visible = true;
  let clock = 20;
  let spinPhase = 0;
  let head = 0;
  let energy = 0;
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let grain = 0;
  const pointer = { inside: false, x: 0, y: 0 };
  const surges: { time: number; amount: number }[] = [];

  const release = () => {
    lineTarget?.dispose();
    downTargets.forEach((item) => item.dispose());
    upTargets.forEach((item) => item.dispose());
    lineTarget = null;
    downTargets = [];
    upTargets = [];
  };

  const draw = (material: THREE.ShaderMaterial, output: THREE.WebGLRenderTarget | null) => {
    quad.material = material;
    renderer.setRenderTarget(output);
    renderer.render(quadScene, camera);
  };

  const shape = () => {
    const settings = settingsRef.current;
    return {
      angle: (clamp(settings.angle, -180, 180) * Math.PI) / 180,
      length: clamp(settings.length, 0.1, 3),
      spread: clamp(settings.spread, 0, 2),
      neck: clamp(settings.neck, 0, 0.5),
      flare: clamp(settings.flare, 0.4, 4),
      twist: clamp(settings.twist, -8, 8),
      sway: clamp(settings.sway, 0, 4),
      breathe: clamp(settings.breathe, 0, 3),
      originX: clamp(settings.originX, -1, 2) * width,
      originY: (1 - clamp(settings.originY, -1, 2)) * height,
    };
  };

  const flowRate = () => {
    const settings = settingsRef.current;
    return clamp(settings.flowSpeed, 0, 3) * clamp(settings.speed, 0, 4) * (1 + energy * 0.3);
  };

  const emission = (time: number, index: number): [number, number] => {
    const settings = settingsRef.current;
    const current = bundle;
    if (!current) return [0, 0];
    const stagger = clamp(settings.stagger, 0, 2);
    const offset = stagger * (0.3 * Math.sin(current.azimuth[index] + 0.4) + 0.7 * (current.seed[index] - 0.5));
    const phase = time * clamp(settings.pulseRate, 0, 4) + offset;
    const wave = settings.reduced ? 0.7 : 0.5 + 0.5 * Math.cos(TAU * phase);
    const swell = 0.78 + 0.22 * Math.sin(time * 0.37 + current.seed[index] * 5);
    let amount = 0.3 + clamp(settings.pulses, 0, 2) * 1.1 * wave * wave * wave * swell;
    for (const surge of surges) {
      const age = time - surge.time - current.seed[index] * 0.45;
      if (age <= 0 || age > 2.5) continue;
      const rise = Math.min(age / 0.22, 1);
      amount += surge.amount * rise * rise * (3 - 2 * rise) * Math.exp(-Math.max(age - 0.22, 0) / 0.35);
    }
    const hue =
      0.5 + 0.5 * Math.sin(TAU * time * clamp(settings.colorFlow, -2, 2) + current.azimuth[index] + current.seed[index] * 0.6);
    return [amount, hue];
  };

  const fill = () => {
    const current = bundle;
    if (!current) return;
    const rate = Math.max(flowRate(), 0.05) * SLOTS;
    const newest = Math.floor(head);
    for (let m = 0; m < RING; m++) {
      const slot = wrap(newest - m, RING);
      const time = clock - m / rate;
      for (let i = 0; i < current.count; i++) {
        const [amount, hue] = emission(time, i);
        const at = (i * RING + slot) * 4;
        current.ring[at] = amount;
        current.ring[at + 1] = amount * hue;
        current.ring[at + 2] = 0;
        current.ring[at + 3] = 0;
      }
    }
    current.texture.needsUpdate = true;
  };

  const ensureBundle = () => {
    const count = Math.round(clamp(settingsRef.current.fibers, 8, 320));
    if (bundle && bundle.count === count) return;
    if (bundle) {
      bundle.geometry.dispose();
      bundle.texture.dispose();
    }
    bundle = buildBundle(count);
    fiberMesh.geometry = bundle.geometry;
    fiberMaterial.uniforms.uLight.value = bundle.texture;
    fill();
  };

  const fiberX = (s: number, index: number) => {
    const current = bundle;
    if (!current) return 0;
    const form = shape();
    const seed = current.seed[index];
    const breath =
      1 + form.breathe * 0.14 * Math.sin(clock * 0.31 + 1.1) + form.breathe * 0.05 * Math.sin(clock * 0.73 + seed * TAU);
    const open = (form.neck + (form.spread * breath - form.neck) * Math.pow(s, form.flare)) * current.radius[index];
    const azimuth = current.azimuth[index] + spinPhase + form.twist * s + 0.05 * s * Math.sin(clock * 0.21 + seed * TAU);
    return (
      Math.cos(azimuth) * open +
      form.sway *
        (0.07 * Math.pow(s, 1.7) * Math.sin(clock * 0.33 + 0.6) +
          0.02 * Math.sin(Math.PI * s) * s * Math.sin(clock * 0.71 + 2.3))
    );
  };

  const deposit = (index: number, s: number, amount: number, heat: number, width: number) => {
    const current = bundle;
    if (!current || amount <= 0) return;
    const center = head - s * SLOTS;
    const newest = Math.floor(head);
    const from = Math.floor(center - width * 3);
    const to = Math.ceil(center + width * 3);
    for (let k = from; k <= to; k++) {
      if (k > newest) break;
      const offset = (k - center) / width;
      const weight = Math.exp(-offset * offset);
      const at = (index * RING + wrap(k, RING)) * 4;
      const add = amount * weight;
      current.ring[at] += add;
      current.ring[at + 1] += add;
      current.ring[at + 2] += add * heat;
    }
    current.texture.needsUpdate = true;
  };

  const toBundle = (clientX: number, clientY: number) => {
    const rect = root.getBoundingClientRect();
    const form = shape();
    const px = (clientX - rect.left - form.originX) / rect.height;
    const py = (rect.height - (clientY - rect.top) - form.originY) / rect.height;
    const c = Math.cos(form.angle);
    const s = Math.sin(form.angle);
    return { x: c * px + s * py, y: -s * px + c * py, length: form.length };
  };

  const strum = () => {
    const current = bundle;
    const settings = settingsRef.current;
    if (!current) return;
    const active = pointer.inside && settings.interactive && settings.hoverPulses && !settings.paused && !settings.reduced;
    if (!active) {
      current.tracked.fill(0);
      return;
    }
    const local = toBundle(pointer.x, pointer.y);
    const s = -local.y / local.length;
    if (s < 0.01 || s > 1) {
      current.tracked.fill(0);
      return;
    }
    const strength = clamp(settings.pulseStrength, 0, 3);
    for (let i = 0; i < current.count; i++) {
      const gap = fiberX(s, i) - local.x;
      if (current.tracked[i] && gap * current.gap[i] < 0 && Math.abs(gap - current.gap[i]) < 0.12) {
        deposit(i, s, 0.9 * strength, 0.4, 5);
      }
      current.gap[i] = gap;
      current.tracked[i] = 1;
    }
  };

  const surge = () => {
    const settings = settingsRef.current;
    if (settings.reduced || settings.paused) return;
    surges.push({ time: clock, amount: 1.5 * clamp(settings.pulseStrength, 0, 3) });
    while (surges.length > 12) surges.shift();
    wake();
  };

  const burst = (clientX: number, clientY: number) => {
    const current = bundle;
    const settings = settingsRef.current;
    if (!current || settings.reduced || settings.paused) return;
    const local = toBundle(clientX, clientY);
    const s = -local.y / local.length;
    const radius = 0.2;
    let hits = 0;
    if (s > 0.01 && s < clamp(settings.reach, 0.1, 1.5)) {
      const strength = clamp(settings.pulseStrength, 0, 3);
      for (let i = 0; i < current.count; i++) {
        const gap = Math.abs(fiberX(s, i) - local.x);
        if (gap > radius) continue;
        const falloff = 1 - (gap / radius) * (gap / radius);
        const jitter = ((current.seed[i] - 0.5) * 4) / SLOTS;
        deposit(i, s + jitter, 1.05 * strength * falloff, 0.35, 7);
        hits += 1;
      }
    }
    if (!hits) surge();
    wake();
  };

  const apply = () => {
    const settings = settingsRef.current;
    const uniforms = fiberMaterial.uniforms;
    const w = width * pixelRatio;
    const h = height * pixelRatio;
    const form = shape();
    const background = parseColor(settings.backgroundColor, [0.04, 0.04, 0.04]);
    const luminance = 0.2126 * background[0] + 0.7152 * background[1] + 0.0722 * background[2];
    const ink = settings.mode === "ink" || (settings.mode === "auto" && luminance > 0.5);
    const labA = toOklab(parseColor(settings.colors[0], [0.48, 0.3, 1]));
    const labB = toOklab(parseColor(settings.colors[1], [1, 0.48, 0.85]));
    uniforms.uResolution.value.set(w, h);
    uniforms.uPixelRatio.value = pixelRatio;
    uniforms.uTime.value = clock;
    uniforms.uSpinPhase.value = spinPhase;
    uniforms.uHead.value = wrap(head, RING);
    uniforms.uOrigin.value.set(form.originX * pixelRatio, form.originY * pixelRatio);
    uniforms.uAngle.value = form.angle;
    uniforms.uLength.value = form.length;
    uniforms.uSpread.value = form.spread;
    uniforms.uNeck.value = form.neck;
    uniforms.uFlare.value = form.flare;
    uniforms.uTwist.value = form.twist;
    uniforms.uSway.value = form.sway;
    uniforms.uBreathe.value = form.breathe;
    uniforms.uLineWidth.value = clamp(settings.lineWidth, 0.4, 6);
    uniforms.uSheath.value = clamp(settings.sheath, 0, 3);
    uniforms.uDefocus.value = clamp(settings.defocus, 0, 2);
    uniforms.uBack.value = 1 - clamp(settings.depth, 0, 1);
    uniforms.uReach.value = clamp(settings.reach, 0.1, 1.5);
    uniforms.uEnergy.value = energy;
    uniforms.uInk.value = ink ? 1 : 0;
    uniforms.uLabA.value.set(labA[0], labA[1], labA[2]);
    uniforms.uLabB.value.set(labB[0], labB[1], labB[2]);
    const composite = compositeMaterial.uniforms;
    composite.uBackground.value.set(toLinear(background[0]), toLinear(background[1]), toLinear(background[2]));
    composite.uGlow.value = clamp(settings.glow, 0, 3);
    composite.uExposure.value = 1.5 * clamp(settings.intensity, 0, 4) * (1 + energy * 0.1);
    composite.uMode.value = ink ? 1 : 0;
    composite.uGrain.value = grain;
  };

  const render = () => {
    if (!lineTarget || !downTargets.length) return;
    ensureBundle();
    apply();
    renderer.setRenderTarget(lineTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(fiberScene, camera);
    let source = lineTarget;
    for (const item of downTargets) {
      downMaterial.uniforms.uSource.value = source.texture;
      downMaterial.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
      draw(downMaterial, item);
      source = item;
    }
    let accumulated = downTargets[downTargets.length - 1];
    for (let k = downTargets.length - 2; k >= 0; k--) {
      upMaterial.uniforms.uSource.value = accumulated.texture;
      upMaterial.uniforms.uBase.value = downTargets[k].texture;
      upMaterial.uniforms.uTexel.value.set(1 / accumulated.width, 1 / accumulated.height);
      draw(upMaterial, upTargets[k]);
      accumulated = upTargets[k];
    }
    compositeMaterial.uniforms.uLines.value = lineTarget.texture;
    compositeMaterial.uniforms.uBloom.value = accumulated.texture;
    draw(compositeMaterial, null);
  };

  const hoverGoal = () => {
    const settings = settingsRef.current;
    return pointer.inside && settings.interactive && !settings.reduced ? clamp(settings.hoverBoost, 0, 2) : 0;
  };

  const step = (dt: number) => {
    const settings = settingsRef.current;
    ensureBundle();
    energy += (hoverGoal() - energy) * (1 - Math.exp(-dt / 0.45));
    if (settings.paused || settings.reduced) return;
    const pace = clamp(settings.speed, 0, 4);
    const before = clock;
    const start = head;
    clock += dt * pace;
    spinPhase += dt * pace * clamp(settings.spin, -4, 4);
    head += flowRate() * SLOTS * dt;
    const current = bundle;
    if (current) {
      for (let k = Math.floor(start) + 1; k <= Math.floor(head); k++) {
        const time = before + ((k - start) / Math.max(head - start, 1e-6)) * (clock - before);
        const slot = wrap(k, RING);
        for (let i = 0; i < current.count; i++) {
          const [amount, hue] = emission(time, i);
          const at = (i * RING + slot) * 4;
          current.ring[at] = amount;
          current.ring[at + 1] = amount * hue;
          current.ring[at + 2] = 0;
          current.ring[at + 3] = 0;
        }
      }
      current.texture.needsUpdate = true;
    }
    while (surges.length && clock - surges[0].time > 3) surges.shift();
    strum();
    grain = (grain + 0.618034) % 1;
  };

  const tick = (now: number) => {
    raf = 0;
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    render();
    const settings = settingsRef.current;
    const animating = !settings.paused && !settings.reduced;
    const settling = Math.abs(energy - hoverGoal()) > 0.002;
    if (visible && !document.hidden && (animating || settling)) raf = requestAnimationFrame(tick);
  };

  function wake() {
    if (destroyed || raf || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  const resize = () => {
    const rect = root.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2) * clamp(settingsRef.current.quality, 0.25, 1);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    const w = Math.round(width * pixelRatio);
    const h = Math.round(height * pixelRatio);
    release();
    lineTarget = target(w, h);
    const levels = clamp(Math.floor(Math.log2(Math.min(w, h) / 8)), 3, 7);
    for (let k = 1; k <= levels; k++) {
      downTargets.push(target(Math.max(1, w >> k), Math.max(1, h >> k)));
      upTargets.push(target(Math.max(1, w >> k), Math.max(1, h >> k)));
    }
    render();
    wake();
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === "touch" || !settingsRef.current.interactive) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (!pointer.inside) {
      pointer.inside = true;
      bundle?.tracked.fill(0);
      wake();
    }
  };

  const onLeave = () => {
    pointer.inside = false;
    bundle?.tracked.fill(0);
    wake();
  };

  const onDown = (event: PointerEvent) => {
    const settings = settingsRef.current;
    if (event.button !== 0 || !settings.interactive || !settings.clickSurge) return;
    burst(event.clientX, event.clientY);
  };

  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("pointercancel", onLeave);
  root.addEventListener("pointerdown", onDown);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(root);
  const intersection = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) wake();
    },
    { rootMargin: "80px" },
  );
  intersection.observe(root);
  const onVisibility = () => {
    if (!document.hidden) wake();
  };
  document.addEventListener("visibilitychange", onVisibility);
  const onLost = (event: Event) => event.preventDefault();
  canvas.addEventListener("webglcontextlost", onLost);
  resize();

  let lastSignature = "";
  return {
    sync: () => {
      const settings = settingsRef.current;
      const signature = [settings.pulses, settings.pulseRate, settings.stagger, settings.colorFlow, settings.reduced].join("|");
      if (signature !== lastSignature) {
        lastSignature = signature;
        fill();
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2) * clamp(settings.quality, 0.25, 1);
      if (Math.abs(ratio - pixelRatio) > 1e-3) resize();
      else render();
      wake();
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointercancel", onLeave);
      root.removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      resizeObserver.disconnect();
      intersection.disconnect();
      release();
      bundle?.geometry.dispose();
      bundle?.texture.dispose();
      plane.dispose();
      [fiberMaterial, downMaterial, upMaterial, compositeMaterial].forEach((item) => item.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
    surge,
  };
};

const LuminousFilaments = forwardRef<LuminousFilamentsHandle, LuminousFilamentsProps>(function LuminousFilaments(
  {
    colors = ["#7B4DFF", "#FF7AD9"],
    backgroundColor = "#0A0A0A",
    mode = "auto",
    fibers = 72,
    lineWidth = 1.5,
    sheath = 0.7,
    defocus = 0.8,
    length = 1.05,
    spread = 1,
    neck = 0.035,
    flare = 1.3,
    originX = 0.5,
    originY = 0,
    angle = 0,
    twist = 0.35,
    depth = 0.6,
    spin = 0,
    sway = 1,
    breathe = 0.5,
    flowSpeed = 0.3,
    pulses = 1.3,
    pulseRate = 0.4,
    stagger = 0.4,
    colorFlow = 0.08,
    reach = 0.85,
    glow = 0.5,
    intensity = 1,
    speed = 1,
    interactive = true,
    hoverPulses = true,
    clickSurge = true,
    pulseStrength = 1,
    hoverBoost = 1,
    paused = false,
    quality = 1,
    className,
    style,
    children,
  },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<Controller | null>(null);
  const reduced = useSyncExternalStore(subscribeToMotion, readMotion, () => false);
  const settingsRef = useRef<Settings>({
    colors,
    backgroundColor,
    mode,
    fibers,
    lineWidth,
    sheath,
    defocus,
    length,
    spread,
    neck,
    flare,
    originX,
    originY,
    angle,
    twist,
    depth,
    spin,
    sway,
    breathe,
    flowSpeed,
    pulses,
    pulseRate,
    stagger,
    colorFlow,
    reach,
    glow,
    intensity,
    speed,
    interactive,
    hoverPulses,
    clickSurge,
    pulseStrength,
    hoverBoost,
    paused,
    quality,
    reduced,
  });

  useEffect(() => {
    settingsRef.current = {
      colors,
      backgroundColor,
      mode,
      fibers,
      lineWidth,
      sheath,
      defocus,
      length,
      spread,
      neck,
      flare,
      originX,
      originY,
      angle,
      twist,
      depth,
      spin,
      sway,
      breathe,
      flowSpeed,
      pulses,
      pulseRate,
      stagger,
      colorFlow,
      reach,
      glow,
      intensity,
      speed,
      interactive,
      hoverPulses,
      clickSurge,
      pulseStrength,
      hoverBoost,
      paused,
      quality,
      reduced,
    };
    controllerRef.current?.sync();
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const controller = createFilaments(root, settingsRef);
    controllerRef.current = controller;
    return () => {
      controller?.destroy();
      controllerRef.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      surge: () => controllerRef.current?.surge(),
    }),
    [],
  );

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate h-full min-h-[240px] w-full overflow-hidden", className)}
      style={{ backgroundColor, ...style }}
    >
      {children && <div className="relative z-10 h-full w-full">{children}</div>}
    </div>
  );
});

LuminousFilaments.displayName = "LuminousFilaments";

export { LuminousFilaments };
export default LuminousFilaments;
