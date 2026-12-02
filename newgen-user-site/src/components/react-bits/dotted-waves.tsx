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

export type DottedWavesPattern = "noise" | "wave" | "rings" | "spiral";
export type DottedWavesShape = "circle" | "ring" | "square" | "diamond";
export type DottedWavesColorBy = "depth" | "height" | "position" | "random";

export interface DottedWavesHandle {
  splash: (x?: number, y?: number) => void;
}

export interface DottedWavesProps {
  colors?: [string, string];
  backgroundColor?: string;
  pattern?: DottedWavesPattern;
  spacing?: number;
  size?: number;
  jump?: number;
  speed?: number;
  frequency?: number;
  turbulence?: number;
  drift?: number;
  direction?: number;
  arms?: number;
  shrink?: number;
  depth?: number;
  shape?: DottedWavesShape;
  stagger?: boolean;
  rotation?: number;
  tilt?: number;
  perspective?: number;
  centerX?: number;
  centerY?: number;
  colorBy?: DottedWavesColorBy;
  glow?: number;
  softness?: number;
  opacity?: number;
  fade?: number;
  interactive?: boolean;
  wake?: number;
  splash?: number;
  rippleSpeed?: number;
  paused?: boolean;
  quality?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

interface Settings {
  colors: [string, string];
  pattern: DottedWavesPattern;
  spacing: number;
  size: number;
  jump: number;
  speed: number;
  frequency: number;
  turbulence: number;
  drift: number;
  direction: number;
  arms: number;
  shrink: number;
  depth: number;
  shape: DottedWavesShape;
  stagger: boolean;
  rotation: number;
  tilt: number;
  perspective: number;
  centerX: number;
  centerY: number;
  colorBy: DottedWavesColorBy;
  glow: number;
  softness: number;
  opacity: number;
  fade: number;
  interactive: boolean;
  wake: number;
  splash: number;
  rippleSpeed: number;
  paused: boolean;
  quality: number;
  reduced: boolean;
}

interface Controller {
  sync: () => void;
  splash: (x?: number, y?: number) => void;
  destroy: () => void;
}

interface Stroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  rate: number;
  radius: number;
}

interface Pulse {
  x: number;
  y: number;
  age: number;
  amount: number;
}

interface Field {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  columns: number;
  rows: number;
}

interface Layout {
  ratio: number;
  spacing: number;
  pad: number;
  ox: number;
  oy: number;
  distance: number;
  cosT: number;
  sinT: number;
}

type Rgb = [number, number, number];

const DEFAULT_COLORS: [string, string] = ["#5227FF", "#B19EEF"];
const MAX_DOTS = 160000;
const MIN_GAP = 3.2;
const MAX_STROKES = 12;
const FIELD_CELL = 1.25;
const FIELD_LIMIT = 256;
const FIELD_IDLE = 7;
const PULSE_TIME = 0.14;

const PATTERNS: Record<DottedWavesPattern, number> = { noise: 0, wave: 1, rings: 2, spiral: 3 };
const SHAPES: Record<DottedWavesShape, number> = { circle: 0, ring: 1, square: 2, diamond: 3 };
const COLOR_MODES: Record<DottedWavesColorBy, number> = { depth: 0, height: 1, position: 2, random: 3 };

const vertexShader = `
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform vec2 uView;
uniform vec2 uBleed;
uniform vec2 uOrigin;
uniform int uCol0;
uniform int uRow0;
uniform int uCols;
uniform float uSpacing;
uniform float uSize;
uniform float uJump;
uniform float uPhase;
uniform float uDrift;
uniform int uPattern;
uniform float uFrequency;
uniform float uTurbulence;
uniform vec2 uDirection;
uniform float uArms;
uniform float uShrink;
uniform float uDepth;
uniform float uStagger;
uniform vec2 uRot;
uniform vec2 uTilt;
uniform float uDistance;
uniform float uFar;
uniform int uColorBy;
uniform vec3 uLabA;
uniform vec3 uLabB;
uniform float uGlow;
uniform float uSoftness;
uniform float uOpacity;
uniform float uFade;
uniform float uMaxPoint;
uniform sampler2D uField;
uniform vec4 uFieldRect;
uniform float uFieldOn;

out vec3 vColor;
out float vAlpha;
out float vRadius;
out float vSpan;
out float vSoft;
out float vHalo;

const float TAU = 6.28318530718;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float ga = hash(i) * TAU;
  float gb = hash(i + vec2(1.0, 0.0)) * TAU;
  float gc = hash(i + vec2(0.0, 1.0)) * TAU;
  float gd = hash(i + vec2(1.0, 1.0)) * TAU;
  float a = dot(vec2(cos(ga), sin(ga)), f);
  float b = dot(vec2(cos(gb), sin(gb)), f - vec2(1.0, 0.0));
  float c = dot(vec2(cos(gc), sin(gc)), f - vec2(0.0, 1.0));
  float d = dot(vec2(cos(gd), sin(gd)), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 labToLinear(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

float field(vec2 q) {
  if (uPattern == 0) {
    vec2 p = q * uFrequency - uDirection * uDrift;
    vec2 r = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.31 + vec2(17.3, 5.1);
    return 0.5 + 0.95 * noise(p) + uTurbulence * 0.6 * noise(r);
  }
  float base;
  if (uPattern == 1) {
    base = -dot(q, uDirection) * uFrequency;
  } else if (uPattern == 2) {
    base = -length(q) * uFrequency;
  } else {
    base = -length(q) * uFrequency + uArms * atan(q.y, q.x + 1e-4) / TAU;
  }
  return base + uTurbulence * 0.8 * noise(q * 0.09 - uDirection * uDrift);
}

void cull() {
  vColor = vec3(0.0);
  vAlpha = 0.0;
  vRadius = 0.0;
  vSpan = 1.0;
  vSoft = 1.0;
  vHalo = 0.0;
  gl_PointSize = 1.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

void main() {
  int id = gl_InstanceID;
  vec2 cell = vec2(float(uCol0 + id % uCols), float(uRow0 + id / uCols));
  cell.x += uStagger * 0.5 * mod(cell.y, 2.0);
  vec2 lattice = cell * uSpacing;
  vec2 plane = vec2(uRot.x * lattice.x - uRot.y * lattice.y, uRot.y * lattice.x + uRot.x * lattice.y);
  float depth = uDistance + plane.y * uTilt.y;
  if (depth < uDistance * 0.12 || depth > uFar) {
    cull();
    return;
  }
  float scale = uDistance / depth;
  vec2 base = uOrigin + vec2(plane.x, -plane.y * uTilt.x) * scale;
  float reach = ((uJump * 0.95 + 1.2) * uSpacing + uSize * (2.0 + 4.0 * uGlow + 2.0 * uSoftness)) * scale + 4.0;
  if (base.x < -reach || base.x > uResolution.x + reach || base.y < -reach || base.y > uResolution.y + reach) {
    cull();
    return;
  }

  float wave = 0.0;
  if (uFieldOn > 0.001) {
    vec2 at = (plane - uFieldRect.xy) * uFieldRect.zw;
    if (at.x > 0.0 && at.y > 0.0 && at.x < 1.0 && at.y < 1.0) wave = clamp(texture(uField, at).r * uFieldOn, -2.0, 2.0);
  }
  float e = 1.0 - exp(-2.6 * max(wave, 0.0));
  float dip = 1.0 - exp(-2.2 * max(-wave, 0.0));

  vec2 q = plane / uSpacing;
  float turn = (uPhase + field(q) + 0.05 * wave) * TAU;
  float s = sin(turn);
  float c = cos(turn);
  float lift = (uJump * 0.5 * s + 0.85 * wave) * uSpacing;
  vec2 screen = base - vec2(0.0, lift * scale);
  float front = 0.5 + 0.5 * c;
  float radius = uSize * scale * mix(mix(1.0, front, uShrink), 1.2, e) * (1.0 - 0.55 * dip);
  float alpha = mix(mix(1.0 - uDepth, 1.0, front), 1.0, e) * (1.0 - 0.45 * dip) * uOpacity;
  float gap = uSpacing * scale;
  alpha *= smoothstep(3.2, 14.0, gap) * (1.0 - smoothstep(uFar * 0.6, uFar, depth));

  vec2 uv = (screen - uBleed) / uView;
  float edge = length((uv - 0.5) * 2.0);
  alpha *= mix(1.0, 1.0 - smoothstep(0.3, 1.32, edge), uFade);

  float tone;
  if (uColorBy == 0) {
    tone = front;
  } else if (uColorBy == 1) {
    tone = 0.5 + 0.5 * s;
  } else if (uColorBy == 2) {
    tone = clamp(0.5 + dot(uv - 0.5, vec2(0.86, -0.5)), 0.0, 1.0);
  } else {
    tone = hash(cell * 1.37 + 11.0);
  }
  tone = mix(tone, 1.0, 0.85 * e);

  float halo = uGlow * radius * 2.2;
  float soft = 1.0 + uSoftness * radius * 1.2;
  if (radius < 0.6) {
    alpha *= (radius / 0.6) * (radius / 0.6);
    radius = 0.6;
  }
  float span = 2.0 * (radius + max(halo, soft)) + 2.0;
  if (span > uMaxPoint) {
    float k = uMaxPoint / span;
    radius *= k;
    halo *= k;
    soft = max(soft * k, 1.0);
    span = uMaxPoint;
  }
  if (alpha < 0.003) {
    cull();
    return;
  }

  vColor = encode(labToLinear(mix(uLabA, uLabB, tone)));
  vAlpha = min(alpha, 1.0);
  vRadius = radius;
  vSpan = span;
  vSoft = soft;
  vHalo = halo;
  gl_PointSize = span;
  gl_Position = vec4(screen.x / uResolution.x * 2.0 - 1.0, 1.0 - screen.y / uResolution.y * 2.0, 0.0, 1.0);
}
`;

const fragmentShader = `
precision highp float;
precision highp int;

uniform int uShape;
uniform vec2 uRot;
uniform float uGlow;

in vec3 vColor;
in float vAlpha;
in float vRadius;
in float vSpan;
in float vSoft;
in float vHalo;

out vec4 fragColor;

void main() {
  vec2 p = (gl_PointCoord - 0.5) * vSpan;
  vec2 l = vec2(uRot.x * p.x - uRot.y * p.y, uRot.y * p.x + uRot.x * p.y);
  float r = vRadius;
  float d;
  if (uShape == 1) {
    d = abs(length(p) - r * 0.8) - max(r * 0.2, 0.6);
  } else if (uShape == 2) {
    vec2 b = abs(l) - vec2(r * 0.84);
    d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - r * 0.06;
  } else if (uShape == 3) {
    d = (abs(l.x) + abs(l.y)) * 0.70710678 - r * 0.9;
  } else {
    d = length(p) - r;
  }
  float core = clamp(0.5 - d / vSoft, 0.0, 1.0);
  float halo = 0.0;
  if (vHalo > 0.0) {
    float o = max(d, 0.0) / vHalo;
    halo = exp(-o * o * 3.0) * uGlow * 0.45;
  }
  float a = max(core, halo) * vAlpha;
  if (a < 0.002) discard;
  fragColor = vec4(vColor * a, a);
}
`;

const passVertex = `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fieldFragment = `
precision highp float;
precision highp int;

uniform sampler2D uState;
uniform vec2 uTexel;
uniform vec2 uCells;
uniform float uDt;
uniform float uSpeed2;
uniform float uDamp;
uniform float uRelax;
uniform int uCount;
uniform vec4 uStrokeA[${MAX_STROKES}];
uniform vec4 uStrokeB[${MAX_STROKES}];

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec4 here = texture(uState, vUv);
  float left = texture(uState, vUv - vec2(uTexel.x, 0.0)).r;
  float right = texture(uState, vUv + vec2(uTexel.x, 0.0)).r;
  float down = texture(uState, vUv - vec2(0.0, uTexel.y)).r;
  float up = texture(uState, vUv + vec2(0.0, uTexel.y)).r;
  float laplace = left + right + down + up - 4.0 * here.r;
  float velocity = here.g + (uSpeed2 * laplace - uDamp * here.g) * uDt;
  vec2 cell = vUv * uCells;
  float kick = 0.0;
  for (int i = 0; i < ${MAX_STROKES}; i++) {
    if (i >= uCount) break;
    vec4 a = uStrokeA[i];
    vec4 b = uStrokeB[i];
    vec2 offset = cell - a.xy;
    vec2 path = a.zw - a.xy;
    float t = clamp(dot(offset, path) / max(dot(path, path), 1e-4), 0.0, 1.0);
    vec2 apart = offset - path * t;
    kick += b.x * exp(-dot(apart, apart) / (b.y * b.y));
  }
  float height = (here.r + velocity * uDt) * exp(-uRelax * uDt) + kick;
  vec2 edge = min(vUv, 1.0 - vUv) * uCells;
  float keep = smoothstep(0.0, 5.0, min(edge.x, edge.y));
  fragColor = vec4(height * keep, velocity * keep, 0.0, 1.0);
}
`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

const smooth01 = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));

const toOklab = ([r, g, b]: Rgb): Rgb => {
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

const isControl = (target: EventTarget | null) => {
  const element = target as Element | null;
  return (
    !!element &&
    typeof element.closest === "function" &&
    !!element.closest("a,button,input,textarea,select,label,summary,[role=button],[contenteditable=true]")
  );
};

const subscribeToMotion = (notify: () => void) => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

const readMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const createWaves = (root: HTMLDivElement, settingsRef: { current: Settings }): Controller | null => {
  const doc = root.ownerDocument;
  const view = doc.defaultView ?? window;
  const canvas = doc.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;display:block;pointer-events:none";
  root.prepend(canvas);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: "high-performance",
    });
  } catch {
    canvas.remove();
    return null;
  }
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    canvas.remove();
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const gl = renderer.getContext();
  const pointRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
  const maxPoint = pointRange && pointRange.length > 1 ? Math.max(16, pointRange[1]) : 64;
  const probe = doc.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const colorCache = new Map<string, Rgb>();

  const readColor = (value: string, fallback: Rgb): Rgb => {
    const cached = colorCache.get(value);
    if (cached) return cached;
    if (!probe) return fallback;
    probe.fillStyle = "#010203";
    probe.fillStyle = value;
    let parsed: Rgb = fallback;
    if (String(probe.fillStyle) !== "#010203" || value.trim().toLowerCase() === "#010203") {
      probe.clearRect(0, 0, 1, 1);
      probe.fillRect(0, 0, 1, 1);
      const pixel = probe.getImageData(0, 0, 1, 1).data;
      parsed = [pixel[0] / 255, pixel[1] / 255, pixel[2] / 255];
    }
    if (colorCache.size > 32) colorCache.clear();
    colorCache.set(value, parsed);
    return parsed;
  };

  const blank = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  blank.needsUpdate = true;
  const fieldType =
    renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float")
      ? THREE.HalfFloatType
      : null;
  const uniforms = {
    uResolution: { value: new THREE.Vector2(1, 1) },
    uView: { value: new THREE.Vector2(1, 1) },
    uBleed: { value: new THREE.Vector2() },
    uOrigin: { value: new THREE.Vector2() },
    uCol0: { value: 0 },
    uRow0: { value: 0 },
    uCols: { value: 1 },
    uSpacing: { value: 20 },
    uSize: { value: 5 },
    uJump: { value: 3 },
    uPhase: { value: 0 },
    uDrift: { value: 0 },
    uPattern: { value: 0 },
    uFrequency: { value: 0.1 },
    uTurbulence: { value: 0.2 },
    uDirection: { value: new THREE.Vector2(1, 0) },
    uArms: { value: 2 },
    uShrink: { value: 1 },
    uDepth: { value: 0.4 },
    uStagger: { value: 0 },
    uRot: { value: new THREE.Vector2(1, 0) },
    uTilt: { value: new THREE.Vector2(1, 0) },
    uDistance: { value: 1000 },
    uFar: { value: 1e30 },
    uColorBy: { value: 0 },
    uLabA: { value: new THREE.Vector3() },
    uLabB: { value: new THREE.Vector3() },
    uGlow: { value: 0 },
    uSoftness: { value: 0 },
    uOpacity: { value: 1 },
    uFade: { value: 0 },
    uMaxPoint: { value: maxPoint },
    uField: { value: blank as THREE.Texture },
    uFieldRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uFieldOn: { value: 0 },
    uShape: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendEquationAlpha: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
  geometry.instanceCount = 0;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const strokeA = Array.from({ length: MAX_STROKES }, () => new THREE.Vector4());
  const strokeB = Array.from({ length: MAX_STROKES }, () => new THREE.Vector4());
  const fieldUniforms = {
    uState: { value: blank as THREE.Texture },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uCells: { value: new THREE.Vector2(1, 1) },
    uDt: { value: 0 },
    uSpeed2: { value: 64 },
    uDamp: { value: 0.75 },
    uRelax: { value: 0.35 },
    uCount: { value: 0 },
    uStrokeA: { value: strokeA },
    uStrokeB: { value: strokeB },
  };
  const fieldMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: fieldUniforms,
    vertexShader: passVertex,
    fragmentShader: fieldFragment,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const quadGeometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(quadGeometry, fieldMaterial);
  quad.frustumCulled = false;
  const fieldScene = new THREE.Scene();
  fieldScene.add(quad);

  let destroyed = false;
  let lost = false;
  let visible = true;
  let raf = 0;
  let last = 0;
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let bleed = 0;
  let phaseClock = 0;
  let driftClock = 0;
  let mapping: Layout | null = null;
  let aim: { x: number; y: number } | null = null;
  let glide: { x: number; y: number } | null = null;
  let press: { id: number; x: number; y: number; t: number } | null = null;
  let field: Field | null = null;
  let fieldRect = { u: 0, v: 0, width: 1, height: 1, cell: 1 };
  let fieldKey = "";
  let lastImpulse = -Infinity;
  let settled = true;
  const strokes: Stroke[] = [];
  const pulses: Pulse[] = [];

  const now = () => view.performance.now() / 1000;

  const running = () => {
    const settings = settingsRef.current;
    return visible && !doc.hidden && !settings.paused && !settings.reduced;
  };

  const ratioFor = () => Math.min(view.devicePixelRatio || 1, 2) * clamp(finite(settingsRef.current.quality, 1), 0.25, 1);

  const bleedFor = () => {
    const settings = settingsRef.current;
    const size = clamp(finite(settings.size, 5), 0.25, 80);
    const grow = 1 + 2.2 * clamp(finite(settings.glow, 0), 0, 1) + 1.2 * clamp(finite(settings.softness, 0), 0, 1);
    const tilt = (clamp(finite(settings.tilt, 0), 0, 80) * Math.PI) / 180;
    let near = 1;
    if (tilt > 0.01) {
      const distance = clamp(finite(settings.perspective, 1.2), 0.3, 6) * Math.max(width, height);
      const below = height * 0.5 * (1 - clamp(finite(settings.centerY, 0), -1.5, 1.5));
      const v = -(below * distance) / (distance * Math.cos(tilt) + below * Math.sin(tilt));
      near = distance / Math.max(distance + v * Math.sin(tilt), distance * 0.12);
    }
    return Math.round(clamp(size * grow * 1.45 * near + 3, 4, 160));
  };

  const layout = () => {
    const settings = settingsRef.current;
    const ratio = pixelRatio;
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const spacing = clamp(finite(settings.spacing, 20), 4, 240) * ratio;
    const size = clamp(finite(settings.size, 5), 0.25, 80) * ratio;
    const jump = clamp(finite(settings.jump, 3), 0, 10);
    const tilt = (clamp(finite(settings.tilt, 0), 0, 80) * Math.PI) / 180;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const turn = (finite(settings.rotation, 0) * Math.PI) / 180;
    const cosR = Math.cos(turn);
    const sinR = Math.sin(turn);
    const distance = clamp(finite(settings.perspective, 1.2), 0.3, 6) * Math.max(width, height) * ratio;
    const pad = bleed * ratio;
    const ox = pad + width * ratio * 0.5 * (1 + clamp(finite(settings.centerX, 0), -1.5, 1.5));
    const oy = pad + height * ratio * 0.5 * (1 + clamp(finite(settings.centerY, 0), -1.5, 1.5));
    const lift = spacing * (jump * 0.95 + 0.6) + size * 3;
    const margin = spacing * 2 + size * 4;
    let uMin: number;
    let uMax: number;
    let vMin: number;
    let vMax: number;
    let far = 1e30;
    if (sinT < 0.01) {
      uMin = -ox - margin;
      uMax = canvasWidth - ox + margin;
      vMin = -(canvasHeight - oy) - lift - margin;
      vMax = oy + lift + margin;
    } else {
      const below = canvasHeight - oy + margin;
      vMin = -(below * distance) / (distance * cosT + below * sinT);
      const above = oy + lift + margin;
      const limit = (spacing * distance) / (MIN_GAP * ratio);
      let vFar = (limit - distance) / sinT;
      const denominator = distance * cosT - above * sinT;
      if (denominator > distance * 0.002) vFar = Math.min(vFar, (above * distance) / denominator);
      const half = Math.max(ox, canvasWidth - ox) + margin;
      const spread = (Math.abs(cosR) + Math.abs(sinR)) ** 2;
      for (let i = 0; i < 32; i++) {
        const reach = (half * (distance + vFar * sinT)) / distance;
        if (((2 * reach * (vFar - vMin)) / (spacing * spacing)) * spread <= MAX_DOTS) break;
        vFar = vMin + (vFar - vMin) * 0.85;
      }
      far = distance + vFar * sinT;
      const reach = (half * far) / distance;
      uMin = -reach;
      uMax = reach;
      vMax = vFar;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [u, v] of [
      [uMin, vMin],
      [uMax, vMin],
      [uMin, vMax],
      [uMax, vMax],
    ]) {
      const x = (cosR * u + sinR * v) / spacing;
      const y = (-sinR * u + cosR * v) / spacing;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const col0 = Math.floor(minX) - 1;
    const row0 = Math.floor(minY) - 1;
    const cols = Math.max(1, Math.ceil(maxX) - col0 + 2);
    const rows = Math.max(1, Math.ceil(maxY) - row0 + 2);
    return {
      ratio,
      spacing,
      size,
      jump,
      cosT,
      sinT,
      cosR,
      sinR,
      distance,
      pad,
      ox,
      oy,
      far,
      col0,
      row0,
      cols,
      count: Math.min(cols * rows, MAX_DOTS),
      uMin,
      uMax,
      vMin,
      vMax,
    };
  };

  const releaseField = () => {
    field?.read.dispose();
    field?.write.dispose();
    field = null;
    fieldKey = "";
  };

  const clearField = () => {
    if (!field) return;
    const previousTarget = renderer.getRenderTarget();
    for (const target of [field.read, field.write]) {
      renderer.setRenderTarget(target);
      renderer.clear(true, false, false);
    }
    renderer.setRenderTarget(previousTarget);
  };

  const prepareField = (frame: ReturnType<typeof layout>) => {
    if (!fieldType) return;
    const cell = frame.spacing * FIELD_CELL;
    const columns = Math.round(clamp(Math.ceil((frame.uMax - frame.uMin) / cell), 16, FIELD_LIMIT));
    const rows = Math.round(clamp(Math.ceil((frame.vMax - frame.vMin) / cell), 16, FIELD_LIMIT));
    const key = `${columns}x${rows}|${frame.uMin.toFixed(0)},${frame.vMin.toFixed(0)},${frame.uMax.toFixed(0)},${frame.vMax.toFixed(0)}`;
    if (key === fieldKey && field) return;
    if (!field || field.columns !== columns || field.rows !== rows) {
      releaseField();
      const options = {
        type: fieldType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: false,
      };
      field = {
        read: new THREE.WebGLRenderTarget(columns, rows, options),
        write: new THREE.WebGLRenderTarget(columns, rows, options),
        columns,
        rows,
      };
    }
    fieldKey = key;
    fieldRect = {
      u: frame.uMin,
      v: frame.vMin,
      width: frame.uMax - frame.uMin,
      height: frame.vMax - frame.vMin,
      cell: (frame.uMax - frame.uMin) / columns,
    };
    clearField();
    lastImpulse = -Infinity;
    settled = true;
  };

  const advanceField = (dt: number) => {
    if (!field || !fieldType || dt <= 0) return;
    const settings = settingsRef.current;
    const cell = fieldRect.width / field.columns;
    strokes.length = 0;
    if (aim && glide && live()) {
      const follow = 1 - Math.exp(-dt / 0.035);
      const x = glide.x + (aim.x - glide.x) * follow;
      const y = glide.y + (aim.y - glide.y) * follow;
      const travel = Math.hypot(x - glide.x, y - glide.y) / cell;
      if (travel > 1e-4) {
        const pace = travel / dt;
        const radius = 1.3;
        const depth = 0.6 * clamp(finite(settings.wake, 1), 0, 3) * clamp(pace / 14, 0.35, 1.6);
        const rate = (depth * pace) / (2 * radius);
        if (rate > 1e-4) {
          strokes.push({ x0: glide.x, y0: glide.y, x1: x, y1: y, rate, radius });
          lastImpulse = now();
        }
      }
      glide.x = x;
      glide.y = y;
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i];
      const start = pulse.age;
      pulse.age += dt;
      if (start >= PULSE_TIME) {
        pulses.splice(i, 1);
        continue;
      }
      const middle = Math.min((start + pulse.age) / 2, PULSE_TIME);
      const rate = pulse.amount * (Math.PI / (2 * PULSE_TIME)) * Math.sin((Math.PI * middle) / PULSE_TIME);
      if (strokes.length < MAX_STROKES) strokes.push({ x0: pulse.x, y0: pulse.y, x1: pulse.x, y1: pulse.y, rate, radius: 2 });
      lastImpulse = now();
    }
    if (now() - lastImpulse > FIELD_IDLE) {
      if (!settled) {
        clearField();
        settled = true;
      }
      return;
    }
    settled = false;
    const speed = clamp(finite(settings.rippleSpeed, 10), 1, 40) / FIELD_CELL;
    const steps = Math.min(6, Math.max(1, Math.ceil((speed * dt) / 0.45)));
    const step = dt / steps;
    const width = fieldRect.width / field.columns;
    const height = fieldRect.height / field.rows;
    const count = Math.min(strokes.length, MAX_STROKES);
    for (let i = 0; i < count; i++) {
      const stroke = strokes[i];
      strokeA[i].set(
        (stroke.x0 - fieldRect.u) / width,
        (stroke.y0 - fieldRect.v) / height,
        (stroke.x1 - fieldRect.u) / width,
        (stroke.y1 - fieldRect.v) / height,
      );
      strokeB[i].set(stroke.rate * step, stroke.radius, 0, 0);
    }
    fieldUniforms.uTexel.value.set(1 / field.columns, 1 / field.rows);
    fieldUniforms.uCells.value.set(field.columns, field.rows);
    fieldUniforms.uSpeed2.value = speed * speed;
    fieldUniforms.uDt.value = step;
    fieldUniforms.uCount.value = count;
    const previousTarget = renderer.getRenderTarget();
    for (let i = 0; i < steps; i++) {
      fieldUniforms.uState.value = field.read.texture;
      renderer.setRenderTarget(field.write);
      renderer.render(fieldScene, camera);
      const swap = field.read;
      field.read = field.write;
      field.write = swap;
    }
    renderer.setRenderTarget(previousTarget);
  };

  const fieldGain = () => (field ? 1 - smooth01((now() - lastImpulse - (FIELD_IDLE - 2)) / 2) : 0);

  const render = () => {
    if (destroyed || lost) return;
    const settings = settingsRef.current;
    const frame = layout();
    mapping = frame;
    uniforms.uResolution.value.set(canvas.width, canvas.height);
    uniforms.uView.value.set(width * frame.ratio, height * frame.ratio);
    uniforms.uBleed.value.set(frame.pad, frame.pad);
    uniforms.uOrigin.value.set(frame.ox, frame.oy);
    uniforms.uCol0.value = frame.col0;
    uniforms.uRow0.value = frame.row0;
    uniforms.uCols.value = frame.cols;
    uniforms.uSpacing.value = frame.spacing;
    uniforms.uSize.value = frame.size;
    uniforms.uJump.value = frame.jump;
    uniforms.uPhase.value = phaseClock;
    uniforms.uDrift.value = driftClock;
    uniforms.uPattern.value = PATTERNS[settings.pattern] ?? 0;
    uniforms.uFrequency.value = clamp(finite(settings.frequency, 0.1), 0, 2);
    uniforms.uTurbulence.value = clamp(finite(settings.turbulence, 0.2), 0, 2);
    const heading = (finite(settings.direction, 0) * Math.PI) / 180;
    uniforms.uDirection.value.set(Math.cos(heading), Math.sin(heading));
    uniforms.uArms.value = Math.round(clamp(finite(settings.arms, 2), 1, 12));
    uniforms.uShrink.value = clamp(finite(settings.shrink, 1), 0, 1);
    uniforms.uDepth.value = clamp(finite(settings.depth, 0.4), 0, 1);
    uniforms.uStagger.value = settings.stagger ? 1 : 0;
    uniforms.uRot.value.set(frame.cosR, frame.sinR);
    uniforms.uTilt.value.set(frame.cosT, frame.sinT);
    uniforms.uDistance.value = frame.distance;
    uniforms.uFar.value = frame.far;
    uniforms.uColorBy.value = COLOR_MODES[settings.colorBy] ?? 0;
    const labA = toOklab(readColor(settings.colors?.[0] ?? DEFAULT_COLORS[0], [0.32, 0.15, 1]));
    const labB = toOklab(readColor(settings.colors?.[1] ?? DEFAULT_COLORS[1], [1, 0.62, 0.99]));
    uniforms.uLabA.value.set(labA[0], labA[1], labA[2]);
    uniforms.uLabB.value.set(labB[0], labB[1], labB[2]);
    uniforms.uGlow.value = clamp(finite(settings.glow, 0), 0, 1);
    uniforms.uSoftness.value = clamp(finite(settings.softness, 0), 0, 1);
    uniforms.uOpacity.value = clamp(finite(settings.opacity, 1), 0, 1);
    uniforms.uFade.value = clamp(finite(settings.fade, 0), 0, 1);
    uniforms.uShape.value = SHAPES[settings.shape] ?? 0;
    prepareField(frame);
    const gain = fieldGain();
    uniforms.uFieldOn.value = gain;
    uniforms.uField.value = gain > 0 && field ? field.read.texture : blank;
    uniforms.uFieldRect.value.set(fieldRect.u, fieldRect.v, 1 / fieldRect.width, 1 / fieldRect.height);
    geometry.instanceCount = frame.count;
    renderer.render(scene, camera);
  };

  const step = (dt: number) => {
    const settings = settingsRef.current;
    phaseClock += dt * clamp(finite(settings.speed, 0.25), -4, 4);
    driftClock += dt * clamp(finite(settings.drift, 0.08), -4, 4);
    advanceField(dt);
  };

  function tick(time: number) {
    raf = 0;
    if (destroyed || lost) return;
    const dt = last ? Math.min(0.05, Math.max(0, (time - last) / 1000)) : 1 / 60;
    last = time;
    step(dt);
    render();
    if (running()) raf = view.requestAnimationFrame(tick);
  }

  function wake() {
    if (destroyed || lost || raf || !running()) return;
    last = 0;
    raf = view.requestAnimationFrame(tick);
  }

  const resize = () => {
    if (destroyed) return;
    const rect = root.getBoundingClientRect();
    width = Math.max(1, root.clientWidth || rect.width);
    height = Math.max(1, root.clientHeight || rect.height);
    pixelRatio = ratioFor();
    bleed = bleedFor();
    canvas.style.left = `${-bleed}px`;
    canvas.style.top = `${-bleed}px`;
    canvas.style.width = `${width + bleed * 2}px`;
    canvas.style.height = `${height + bleed * 2}px`;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width + bleed * 2, height + bleed * 2, false);
    render();
    wake();
  };

  const toPlane = (x: number, y: number) => {
    const frame = mapping;
    if (!frame) return null;
    const ratio = frame.ratio;
    const across = (x + bleed) * ratio - frame.ox;
    const up = frame.oy - (y + bleed) * ratio;
    if (frame.sinT < 0.01) return { u: across / ratio, v: up / ratio };
    const denominator = frame.distance * frame.cosT - up * frame.sinT;
    if (denominator <= frame.distance * 0.02) return null;
    const v = (up * frame.distance) / denominator;
    const depth = frame.distance + v * frame.sinT;
    return { u: (across * depth) / frame.distance / ratio, v: v / ratio };
  };

  const local = (clientX: number, clientY: number) => {
    const rect = root.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (clientX - rect.left) * (width / rect.width),
      y: (clientY - rect.top) * (height / rect.height),
    };
  };

  const live = () => {
    const settings = settingsRef.current;
    return settings.interactive && !settings.reduced && !settings.paused && !destroyed && !lost;
  };

  const stir = (clientX: number, clientY: number) => {
    const settings = settingsRef.current;
    if (!live() || clamp(finite(settings.wake, 1), 0, 3) <= 0 || !fieldType || !mapping) {
      aim = null;
      return;
    }
    const spot = local(clientX, clientY);
    const point = spot ? toPlane(spot.x, spot.y) : null;
    if (!point) {
      aim = null;
      return;
    }
    const ratio = mapping.ratio;
    aim = { x: point.u * ratio, y: point.v * ratio };
    if (!glide) glide = { x: aim.x, y: aim.y };
    wake();
  };

  const release = () => {
    aim = null;
    glide = null;
  };

  const splashAt = (x: number, y: number, amount: number) => {
    if (!live() || amount <= 0 || !fieldType || !mapping) return;
    const point = toPlane(x, y);
    if (!point) return;
    const ratio = mapping.ratio;
    if (pulses.length >= 4) pulses.shift();
    pulses.push({ x: point.u * ratio, y: point.v * ratio, age: 0, amount: 4 * clamp(amount, 0, 3) });
    lastImpulse = now();
    wake();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    stir(event.clientX, event.clientY);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch" || event.button !== 0 || isControl(event.target)) return;
    const spot = local(event.clientX, event.clientY);
    if (spot) splashAt(spot.x, spot.y, finite(settingsRef.current.splash, 1));
  };

  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") release();
  };

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    press = { id: touch.identifier, x: touch.clientX, y: touch.clientY, t: now() };
    release();
    stir(touch.clientX, touch.clientY);
  };

  const onTouchMove = (event: TouchEvent) => {
    const touch = Array.from(event.touches).find((item) => !press || item.identifier === press.id) ?? event.touches[0];
    if (touch) stir(touch.clientX, touch.clientY);
  };

  const onTouchEnd = (event: TouchEvent) => {
    const tap = press;
    press = null;
    release();
    if (!tap || isControl(event.target)) return;
    const touch = Array.from(event.changedTouches).find((item) => item.identifier === tap.id);
    if (!touch) return;
    if (Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 10 || now() - tap.t > 0.5) return;
    const spot = local(touch.clientX, touch.clientY);
    if (spot) splashAt(spot.x, spot.y, finite(settingsRef.current.splash, 1));
  };

  const onTouchCancel = () => {
    press = null;
    release();
  };

  const onVisibility = () => {
    last = 0;
    if (!doc.hidden) wake();
  };

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    view.cancelAnimationFrame(raf);
    raf = 0;
  };

  const onRestored = () => {
    lost = false;
    field = null;
    fieldKey = "";
    resize();
  };

  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointerleave", onPointerLeave);
  root.addEventListener("touchstart", onTouchStart, { passive: true });
  root.addEventListener("touchmove", onTouchMove, { passive: true });
  root.addEventListener("touchend", onTouchEnd, { passive: true });
  root.addEventListener("touchcancel", onTouchCancel, { passive: true });
  doc.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(root);
  const intersection = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      last = 0;
      if (visible) wake();
    },
    { rootMargin: "80px" },
  );
  intersection.observe(root);
  resize();

  return {
    sync: () => {
      if (destroyed || lost) return;
      if (Math.abs(ratioFor() - pixelRatio) > 1e-3 || Math.abs(bleedFor() - bleed) > 1) {
        resize();
        return;
      }
      if (!raf) render();
      wake();
    },
    splash: (x = 0.5, y = 0.5) => {
      const settings = settingsRef.current;
      splashAt(clamp(x, 0, 1) * width, clamp(y, 0, 1) * height, clamp(finite(settings.splash, 1), 0, 3) || 1);
    },
    destroy: () => {
      destroyed = true;
      view.cancelAnimationFrame(raf);
      raf = 0;
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerdown", onPointerDown);
      root.removeEventListener("pointerleave", onPointerLeave);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd);
      root.removeEventListener("touchcancel", onTouchCancel);
      doc.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      resizeObserver.disconnect();
      intersection.disconnect();
      releaseField();
      geometry.dispose();
      material.dispose();
      quadGeometry.dispose();
      fieldMaterial.dispose();
      blank.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
};

const DottedWaves = forwardRef<DottedWavesHandle, DottedWavesProps>(function DottedWaves(
  {
    colors = DEFAULT_COLORS,
    backgroundColor = "#0a0a0a",
    pattern = "noise",
    spacing = 20,
    size = 4,
    jump = 3,
    speed = 0.25,
    frequency = 0.08,
    turbulence = 0.25,
    drift = 0.06,
    direction = 0,
    arms = 2,
    shrink = 1,
    depth = 0.5,
    shape = "circle",
    stagger = false,
    rotation = 0,
    tilt = 0,
    perspective = 1.2,
    centerX = 0,
    centerY = 0,
    colorBy = "depth",
    glow = 0,
    softness = 0,
    opacity = 1,
    fade = 0,
    interactive = true,
    wake = 1,
    splash = 1,
    rippleSpeed = 10,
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
  const settings: Settings = {
    colors,
    pattern,
    spacing,
    size,
    jump,
    speed,
    frequency,
    turbulence,
    drift,
    direction,
    arms,
    shrink,
    depth,
    shape,
    stagger,
    rotation,
    tilt,
    perspective,
    centerX,
    centerY,
    colorBy,
    glow,
    softness,
    opacity,
    fade,
    interactive,
    wake,
    splash,
    rippleSpeed,
    paused,
    quality,
    reduced,
  };
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
    controllerRef.current?.sync();
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const controller = createWaves(root, settingsRef);
    controllerRef.current = controller;
    return () => {
      controller?.destroy();
      controllerRef.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      splash: (x?: number, y?: number) => controllerRef.current?.splash(x, y),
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

DottedWaves.displayName = "DottedWaves";

export { DottedWaves };
export default DottedWaves;
