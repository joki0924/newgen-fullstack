export type CausticsOptions = {
  /** Render the effect at all. When false the stage keeps the plain photograph. */
  enabled?: boolean
  /** How tightly the caustic web is packed. Higher is finer, like shallower water. */
  scale?: number
  /** Multiplier on the whole animation. 0.5 is a still pool, 2 is a disturbed one. */
  speed?: number
  /** How hard the light is added. Past ~0.9 the highlights clip on pale packaging. */
  intensity?: number
  /** How much brighter a surface has to be to catch more light. 0 lights everything equally. */
  response?: number
  /** How far the photograph bends under the surface, in UV units. Past ~0.01 it reads as a bug. */
  refraction?: number
  /** How much the water darkens between the bright lines. Gives the light something to be against. */
  shade?: number
  /** Colour of the light, as linear RGB. Daylight through water is near-white and slightly cool. */
  color?: [number, number, number]
  /**
   * How much of the theme's own colour the water takes, 0–1.
   *
   * The photograph is a product on a white pool, so on any theme but the neutral one the stage
   * used to sit as a white rectangle in a coloured section, and in dark mode it glared. This
   * mixes `--primary` into the water — keyed on brightness, so the pale surface takes the colour
   * and the product on top of it does not. 0 keeps the photograph exactly as shot.
   */
  tint?: number
  /**
   * How far the water is pulled toward the page's own surface colour, 0–1.
   *
   * This is the dark-mode answer, written without a dark-mode branch: the plate colour is read
   * from `--card` in the live cascade, so on a light theme the white pool is mixed toward white
   * and nothing visibly changes, while on a dark theme the same rule sinks it to the page.
   */
  plate?: number
}

/*
  Tuned down from the first pass, which was legible as an effect rather than as light. The give-
  away was that you could read the caustic web across the flat backdrop of the shot as clearly as
  across the product — at that strength it stops being the room the product is in and becomes a
  texture laid over the photograph. Roughly half the intensity, a coarser web and a lighter touch
  on the refraction put it back behind the product where it belongs.

  Every one of these is a prop. A section that wants the louder version can still ask for it.
*/
export const causticsDefaults = {
  enabled: true,
  scale: 2.4,
  speed: 0.85,
  intensity: 0.26,
  response: 0.7,
  refraction: 0.0032,
  shade: 0.06,
  color: [1, 0.985, 0.95],
  tint: 0.45,
  plate: 0.85,
} satisfies Required<CausticsOptions>

/**
 * Passes of the caustic loop.
 *
 * Four is the point where another pass stops adding structure you can see and starts costing
 * frames on integrated graphics, which is most of the machines this will run on.
 */
const causticPasses = 4

export const vertexShaderSource = `#version 300 es
in vec2 position;
out vec2 vUv;

void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

export function buildFragmentShaderSource(options: Required<CausticsOptions>): string {
  const [red, green, blue] = options.color

  return `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform sampler2D uNextTexture;
uniform vec2 uPlaneSize;
uniform vec2 uImageSize;
uniform vec2 uNextImageSize;
uniform float uTime;
uniform float uFade;
uniform vec3 uTint;
uniform vec3 uPlate;
uniform float uTintAmount;
uniform float uPlateAmount;

#define SCALE ${options.scale.toFixed(4)}
#define SPEED ${options.speed.toFixed(4)}
#define INTENSITY ${options.intensity.toFixed(4)}
#define RESPONSE ${options.response.toFixed(4)}
#define REFRACTION ${options.refraction.toFixed(5)}
#define SHADE ${options.shade.toFixed(4)}
#define PASSES ${causticPasses}
#define LIGHT_COLOR vec3(${red.toFixed(4)}, ${green.toFixed(4)}, ${blue.toFixed(4)})

const float TAU = 6.283185307179586;

/** Maps the quad onto an image the way \`object-fit: cover\` would, so nothing stretches. */
vec2 coverUv(vec2 uv, vec2 imageSize) {
  float planeAspect = uPlaneSize.x / uPlaneSize.y;
  float imageAspect = imageSize.x / imageSize.y;
  vec2 ratio = planeAspect < imageAspect
    ? vec2(planeAspect / imageAspect, 1.0)
    : vec2(1.0, imageAspect / planeAspect);

  return (uv - 0.5) * ratio + 0.5;
}

float luminance(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

/**
 * The surface itself: two crossed sine trains per axis, on periods that do not divide into each
 * other. That is the whole trick — a single sine gives a corrugated-iron ripple that visibly
 * repeats, and two incommensurate ones never quite line up again.
 */
vec2 surfaceSlope(vec2 uv, float time) {
  return vec2(
    sin(uv.y * 17.0 + time * 1.3) + sin(uv.y * 6.5 - time * 0.79),
    cos(uv.x * 14.0 - time * 1.07) + sin(uv.x * 8.3 + time * 0.61)
  ) * 0.5;
}

/**
 * The caustic web.
 *
 * Each pass folds the plane back through itself on a slightly different clock, and the reciprocal
 * of the distance to the folded point is what pinches the bright lines into thin filaments. The
 * final power is a contrast curve: without it the field is an even glow rather than a web.
 */
float causticField(vec2 uv, float time) {
  vec2 point = mod(uv * TAU * SCALE, TAU) - 250.0;
  vec2 folded = point;
  float accumulated = 1.0;

  for (int pass = 0; pass < PASSES; pass++) {
    float clock = time * (1.0 - 3.5 / float(pass + 1));
    folded = point + vec2(
      cos(clock - folded.x) + sin(clock + folded.y),
      sin(clock - folded.y) + cos(clock + folded.x)
    );
    accumulated += 1.0 / length(vec2(
      point.x / (sin(folded.x + clock) / 0.005),
      point.y / (cos(folded.y + clock) / 0.005)
    ));
  }

  accumulated /= float(PASSES);
  accumulated = 1.17 - pow(accumulated, 1.4);

  return clamp(pow(abs(accumulated), 8.0), 0.0, 1.0);
}

void main() {
  float time = uTime * SPEED;

  /*
    The cross-fade disturbs the water rather than dissolving one photo into another. The bump
    peaks halfway through the change and is back to nothing at both ends, so the surface is
    calm before and after, and the cut itself happens while it is least readable.
  */
  float turbulence = 1.0 + uFade * (1.0 - uFade) * 5.0;
  vec2 offset = surfaceSlope(vUv, time) * REFRACTION * turbulence;

  vec3 current = texture(uTexture, coverUv(vUv + offset, uImageSize)).rgb;
  vec3 incoming = texture(uNextTexture, coverUv(vUv + offset, uNextImageSize)).rgb;
  vec3 base = mix(current, incoming, uFade);

  float light = causticField(vUv, time);

  // The photograph decides the response: a surface already catching light takes more of it.
  float surface = mix(1.0 - RESPONSE, 1.0, luminance(base));

  /*
    Light falls from above, so the pool is brightest at the top of the stage and gives out
    before the bottom edge. A field of even brightness reads as a filter over the picture.
  */
  float depth = mix(1.0, 0.35, smoothstep(0.15, 0.95, 1.0 - vUv.y));

  // Sit the water down a touch first, so the bright filaments have something to be brighter than.
  vec3 color = base * (1.0 - SHADE * (1.0 - light));

  /*
    The theme, applied to the water and not to the product.

    water keys on how pale and how colourless a pixel is: the pool is both, the packaging is
    neither, so the mix reaches the surface the product is lying on and stops at its edge. Doing
    it as a flat overlay instead recolours the tube, and the photograph stops being of a product.

    The plate mix runs first and carries the mode — pulled toward --card, which is white on a
    light theme (no visible change) and near-black on a dark one (the glare goes). The tint mix
    runs second and carries the hue, scaled by the pixel's own brightness so the colour arrives
    as light on water rather than as paint.
  */
  float paleness = smoothstep(0.55, 0.95, luminance(color));
  float colourless = 1.0 - smoothstep(0.04, 0.22, max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b));
  float water = paleness * colourless;

  color = mix(color, uPlate, water * uPlateAmount);

  /*
    The tint carries the theme's hue and none of its brightness.

    Mixing straight toward --primary was the first attempt and it fails on the neutral theme,
    where primary is nearly black: the white pool went grey and the photograph looked washed.
    Dividing the colour through by its own luminance leaves a hue with the brightness taken out,
    so a grey primary resolves to white and changes nothing, while a teal one colours the water
    at exactly the brightness it already had.
  */
  vec3 hue = uTint / max(luminance(uTint), 0.001);
  color = mix(color, clamp(hue * luminance(color), 0.0, 1.0), water * uTintAmount);

  color += LIGHT_COLOR * light * surface * depth * INTENSITY;

  /*
    A trace of grain. Wide, soft gradients over a photograph band badly on eight-bit output,
    and a little noise is what hides the steps.
  */
  float grain = fract(sin(dot(vUv * uPlaneSize, vec2(12.9898, 78.233))) * 43758.5453123);
  color += (grain - 0.5) * 0.012;

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`
}

export function compileShader(gl: WebGL2RenderingContext, source: string, type: number): WebGLShader | null {
  const shader = gl.createShader(type)

  if (!shader) {
    return null
  }

  gl.shaderSource(shader, source)
  gl.compileShader(shader)

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }

  return shader
}
