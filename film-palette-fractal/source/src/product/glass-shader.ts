/**
 * Reeded ("fractal") glass fragment shader.
 *
 * The background is a smooth aurora field built from up to ten colour stops
 * placed on one shared square, each with its own weight. The glass layer
 * divides the artwork into ribs and every rib refracts that field like a
 * cylindrical lens. Colour and stripe therefore bend together, because both
 * come from one sample taken through the lens.
 *
 * The rib layout is described by a scalar rib field `t` whose iso-lines are the
 * rib centre lines, plus its gradient `gt`. Refraction moves the sampled point
 * along `normalize(gt)` and along nothing else, which is what a cylindrical
 * lens does: it has optical power across its axis and none along it. Every
 * shape variant supplies its own `t` and `gt`; the lens, seam, dispersion, and
 * glare math below is shared and unchanged between them.
 */

export const GLASS_MAX_STOPS = 10;

export const GLASS_SHAPE_IDS = [
  "vertical",
  "diagonal",
  "radial",
  "concentric",
  "wavy",
] as const;

export type GlassShapeId = (typeof GLASS_SHAPE_IDS)[number];

/** Shader branch index per shape. Kept in sync with `GLASS_SHAPE_IDS`. */
export const GLASS_SHAPE_INDEX: Readonly<Record<GlassShapeId, number>> = {
  concentric: 3,
  diagonal: 1,
  radial: 2,
  vertical: 0,
  wavy: 4,
};

/**
 * Per-shape rib field. Each snippet assigns `t` (the rib coordinate) and `gt`
 * (its gradient in uv space). They are exported separately so each shape's
 * geometry can be asserted on its own: the vertical snippet in particular must
 * never reference `uv.y`, because a y term there bends the rib centre lines
 * themselves instead of refracting through them.
 */
export const GLASS_SHAPE_RIB_FIELDS: Readonly<Record<GlassShapeId, string>> = {
  concentric: `
    // Concentric: rings around the top-right corner. The radius is measured
    // in frame widths, with y in the same unit, so the rings stay round in
    // every format and are as wide as Vertical's ribs at the same Slats.
    vec2 mc = vec2(1.0, 1.0 / uAspect);
    vec2 rc = (uv - uShapeOrigin) * mc;
    float radc = max(length(rc), 1.0e-4);
    t = radc;
    // The rib normal in the frame is outward; in uv it is that direction over
    // the metric, and the gradient is projected on it so one step along it
    // still lands on the rib centre.
    vec2 vc = normalize(rc / mc);
    gt = vc * dot((rc / radc) * mc, vc);
  `,
  diagonal: `
    // Diagonal: parallel ribs tilted by uShapeAngle. The coordinate is an
    // affine function of position, so the centre lines stay exactly straight.
    vec2 axis = vec2(cos(uShapeAngle), sin(uShapeAngle));
    float span = abs(axis.x) + abs(axis.y);
    t = dot(uv - 0.5, axis) / span + 0.5;
    gt = axis / span;
  `,
  radial: `
    // Radial: straight rays from the top-right corner. The coordinate is the
    // angle in quarter turns, so Slats rays fan across the 90 degrees the
    // frame shows. A quarter turn is exactly 1 and uSlats is an integer, so
    // fract() is continuous across the angular wrap and the rays carry no seam.
    // Angles are measured in the frame's real proportions, so the rays are
    // evenly spaced in every format.
    vec2 mr = vec2(1.0, 1.0 / uAspect);
    vec2 rr = (uv - uShapeOrigin) * mr;
    float radr = max(length(rr), 1.0e-3);
    float quarter = 0.25 * TAU;
    t = atan(rr.y, rr.x) / quarter;
    // Tangential in the frame; projected into uv the same way as Concentric.
    vec2 vr = normalize(vec2(-rr.y, rr.x) / mr);
    gt = vr * dot(vec2(-rr.y, rr.x) / (radr * radr * quarter) * mr, vr);
  `,
  vertical: `
    // Vertical: the rib coordinate is x alone, so the rib centre lines are
    // exactly straight verticals at every Amount. No y term may enter here.
    t = uv.x;
    gt = vec2(1.0, 0.0);
  `,
  wavy: `
    // Wavy: ribs flow along a gentle sine. This is the one shape whose centre
    // lines are curved by design, so the amplitude is capped low enough that
    // the maximum rib tilt stays around eighteen degrees.
    float amp = uShapeFlow * 0.035;
    float freq = 0.9 + uShapeFlow * 0.6;
    float phase = TAU * freq * uv.y;
    t = uv.x + amp * sin(phase);
    gt = vec2(1.0, amp * TAU * freq * cos(phase));
  `,
};

const ribFieldBranch = `
  float t;
  vec2 gt;
  if (uShape == ${GLASS_SHAPE_INDEX.diagonal}) {${GLASS_SHAPE_RIB_FIELDS.diagonal}
  } else if (uShape == ${GLASS_SHAPE_INDEX.radial}) {${GLASS_SHAPE_RIB_FIELDS.radial}
  } else if (uShape == ${GLASS_SHAPE_INDEX.concentric}) {${GLASS_SHAPE_RIB_FIELDS.concentric}
  } else if (uShape == ${GLASS_SHAPE_INDEX.wavy}) {${GLASS_SHAPE_RIB_FIELDS.wavy}
  } else {${GLASS_SHAPE_RIB_FIELDS.vertical}
  }`;

export const glassVertexShader = `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const glassFragmentShader = `
precision highp float;

varying vec2 vUv;

uniform vec3 uStopColor[${GLASS_MAX_STOPS}];
uniform vec2 uStopPos[${GLASS_MAX_STOPS}];
uniform float uStopWeight[${GLASS_MAX_STOPS}];
uniform int uStopCount;
uniform float uGlass;
uniform float uAmount;
uniform float uSlats;
uniform float uIridescence;
uniform float uSharpness;
uniform float uGlare;
uniform int uGlareBlend;
uniform int uShape;
uniform float uShapeAngle;
uniform float uShapeFlow;
uniform vec2 uShapeOrigin;

// Light style. uStyle 1 replaces the palette field with a palette gradient lit
// by a curved rim of light; with Glass on, the same glass refracts the light.
uniform int uStyle;
uniform vec3 uTone[6];
uniform float uToneAt[6];
uniform int uToneCount;
uniform vec3 uLineTone;
uniform float uBlend;
uniform float uAspect;
uniform vec2 uLightCenter;
uniform vec2 uLightNormal;
uniform float uLightRadius;
uniform float uLightSpread;
uniform float uLightEdge;
uniform float uLightCore;
uniform float uLightLine;
uniform float uGrain;

// Quality pass (blueprint 2026-10-23). Every one is off at 0, and off leaves
// the image exactly as before.
uniform float uRibEdge;
uniform float uDepth;
uniform float uSoftness;
uniform float uSurfaceGrain;
// Seam darkness: how dark the joint between ribs is. 1 is the original shade.
uniform float uSeam;

// The series icon behind the glass: a silhouette texture (white = icon),
// where it sits (centre and half size in uv), and how it shows.
uniform sampler2D uIcon;
uniform int uIconOn;
uniform vec4 uIconRect;
uniform int uIconMode;
uniform float uIconOpacity;
uniform vec3 uIconLight;

const float TAU = 6.28318530718;

/**
 * Inverse-distance weighting: each stop owns a soft radial region.
 *
 * The falloff is distance^4, so where two stops meet, the boundary sits where
 * weight_i^2 / d_i^4 is equal, which puts the region radius at sqrt(weight).
 * Squaring the weight therefore makes the area a stop covers grow linearly
 * with its weight. A weight of exactly 1 multiplies by 1.0, so equal weights
 * render bit-for-bit like the unweighted field.
 */
vec3 field(vec2 p) {
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < ${GLASS_MAX_STOPS}; i++) {
    if (i >= uStopCount) { break; }
    vec2 d = p - uStopPos[i];
    float dist2 = dot(d, d) + 2.0e-4;
    float k = uStopWeight[i];
    float w = (k * k) / (dist2 * dist2);
    acc += uStopColor[i] * w;
    wsum += w;
  }
  return acc / max(wsum, 1.0e-6);
}

/** Monotonic warp: rib widths vary instead of being uniform. */
float warpX(float x) {
  return x
    + 0.150 * sin(TAU * x) / TAU
    + 0.095 * sin(2.0 * TAU * x + 1.7) / (2.0 * TAU)
    + 0.060 * sin(4.0 * TAU * x + 0.4) / (4.0 * TAU);
}

vec3 blendOverlay(vec3 b, vec3 s) {
  return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
}

vec3 blendSoftLight(vec3 b, vec3 s) {
  return mix(
    2.0 * b * s + b * b * (1.0 - 2.0 * s),
    sqrt(max(b, 0.0)) * (2.0 * s - 1.0) + 2.0 * b * (1.0 - s),
    step(0.5, s)
  );
}

vec3 applyGlare(vec3 base, float glare) {
  if (glare <= 0.0) { return base; }
  vec3 lift = vec3(glare);
  if (uGlareBlend == 1) {
    return base + lift - base * lift;
  }
  if (uGlareBlend == 3) {
    return base + lift;
  }
  vec3 layer = vec3(0.5) + lift * 0.5;
  if (uGlareBlend == 2) {
    return blendSoftLight(base, layer);
  }
  return blendOverlay(base, layer);
}

vec3 toSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

/** OKLab to linear sRGB. */
vec3 oklabToLinear(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.291485548 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  );
}

/** One gradient point by index; uniform arrays are read with constant indices. */
vec3 tonePoint(int index) {
  vec3 point = uTone[0];
  for (int i = 1; i < 6; i++) {
    if (i == index) { point = uTone[i]; }
  }
  return point;
}

/** One point's place along the gradient, read like tonePoint. */
float toneKnot(int index) {
  float knot = uToneAt[0];
  for (int i = 1; i < 6; i++) {
    if (i == index) { knot = uToneAt[i]; }
  }
  return knot;
}

/**
 * The light's colour at t: a Catmull-Rom curve in OKLab through the shadow,
 * the main colours, and the light tint, each segment stretched between the
 * places set on the light pad. It passes through each colour, and its joins
 * have no corners, so it never bands. Same as toneAt in light-field.ts.
 */
vec3 toneColor(float t) {
  int last = uToneCount - 1;
  float at = clamp(t, 0.0, 1.0);
  int i = 0;
  for (int k = 1; k < 6; k++) {
    if (k < last && at >= toneKnot(k)) { i = k; }
  }
  float k0 = toneKnot(i);
  float f = clamp((at - k0) / max(toneKnot(i + 1) - k0, 1.0e-4), 0.0, 1.0);
  vec3 p0 = tonePoint(i > 0 ? i - 1 : 0);
  vec3 p1 = tonePoint(i);
  vec3 p2 = tonePoint(i + 1);
  vec3 p3 = tonePoint(i + 2 < last ? i + 2 : last);
  vec3 lab = 0.5 * (2.0 * p1 + (-p0 + p2) * f
    + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f * f
    + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f * f * f);
  return max(oklabToLinear(lab), vec3(0.0));
}

/**
 * Color blend: a binomial average of the gradient around t, so neighbouring
 * colours run further into each other. Same five taps as light-field.ts.
 */
vec3 blendedTone(float t) {
  if (uBlend <= 0.0) { return toneColor(t); }
  // Fades out toward both ends, so the shadow stays deep and the top clean.
  float ends = clamp(t / 0.3, 0.0, 1.0) * clamp((1.0 - t) / 0.15, 0.0, 1.0);
  float step = uBlend * 0.18 * ends;
  return (toneColor(t - 2.0 * step) + 4.0 * toneColor(t - step) + 6.0 * toneColor(t)
    + 4.0 * toneColor(t + step) + toneColor(t + 2.0 * step)) / 16.0;
}

float grainHash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

/**
 * Light value: a soft fall inside the rim (Spread), a sharp one outside
 * (Edge), and a thin line on it, all fading away on the side of the circle
 * the light does not face. The same
 * expression lives in light-field.ts for tests.
 */
// Grain on a fixed grid of the frame, so it has the same size in the preview
// and in a 4K export. It is read at the shaded point, never at a refracted
// one, so the glass cannot stretch it into streaks.
float lightGrain(vec2 uv) {
  vec2 p = vec2(uv.x * uAspect, uv.y);
  vec2 cell = floor(p / sqrt(uAspect) * 900.0);
  return (grainHash(cell) - 0.5) * uGrain;
}

// The light at one point, with grain from the shaded point (so the glass,
// which samples the light at a refracted point, cannot stretch the grain).
// The rim reaches the top of the gradient; Line whitens a thin core on it.
vec3 lightAt(vec2 uv, float grain) {
  vec2 p = vec2(uv.x * uAspect, uv.y);
  vec2 fromCenter = p - uLightCenter;
  float d = length(fromCenter) - uLightRadius;
  // Inside, light decays exponentially from the edge: smooth all the way in.
  // The light faces its angle: full on that side of the circle, gone opposite.
  float facing = smoothstep(-0.2, 0.8, dot(fromCenter / max(length(fromCenter), 1.0e-5), uLightNormal));
  float inside = d < 0.0 ? exp(d / uLightSpread) : 1.0;
  // Past the rim the light keeps its colour and fades into the shadow, instead
  // of running back down through every colour as a band.
  float outside = d < 0.0 ? 1.0 : exp(-(d / uLightEdge) * (d / uLightEdge));
  float core = exp(-(d / uLightCore) * (d / uLightCore)) * facing;
  float value = (1.0 - exp(-1.26 * inside * facing)) / (1.0 - exp(-1.26)) + grain;
  vec3 col = mix(toneColor(grain), blendedTone(value), outside);
  col = mix(col, max(oklabToLinear(uLineTone), vec3(0.0)), clamp(uLightLine * core, 0.0, 1.0));
  return toSrgb(col);
}

vec3 lightField(vec2 uv) {
  return lightAt(uv, lightGrain(uv));
}

// What the glass looks through: the palette field, or in the Light style the
// light. The glass itself is the same for both.
/**
 * The icon inside the scene: Shadow takes the light away where the icon is,
 * Light makes it glow in a pale tint of the palette's most vivid colour. The glass samples
 * the scene at the refracted point, so the icon breaks across the ribs like
 * any other part of the scene.
 */
vec3 withIcon(vec3 col, vec2 uv) {
  if (uIconOn == 0) { return col; }
  vec2 q = (uv - uIconRect.xy) / uIconRect.zw * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) { return col; }
  float cover = texture2D(uIcon, q).r * uIconOpacity;
  // Light screens the glow over the scene, so the icon always reads brighter
  // than what is behind it, even on its own colour.
  if (uIconMode == 1) { return 1.0 - (1.0 - col) * (1.0 - uIconLight * cover); }
  return col * (1.0 - cover);
}

vec3 backdrop(vec2 uv, float grain) {
  if (uStyle == 1) { return withIcon(lightAt(uv, grain), uv); }
  return withIcon(field(uv), uv);
}

/**
 * What one point of glass shows: the scene behind it at the refracted point,
 * split per channel by Iridescence, and out of focus by Softness (a centre
 * sample and a golden-angle disc, round on screen, turned at random per
 * pixel so the samples read as fine grain rather than echoes). One loop with one
 * backdrop call, so the shader compiles a single copy of the scene however
 * many samples are taken.
 */
vec3 sampleGlass(vec2 base, vec2 chroma, float grain) {
  bool split = uIridescence > 0.001;
  // Split and soft at once costs three samples per tap, so it takes fewer
  // taps to keep the preview fluid.
  int taps = uSoftness > 0.0 ? (split ? 6 : 10) : 1;
  float radius = uSoftness * 0.2;
  // The turn uses the grain's fixed grid, so preview and export match.
  vec2 cell = floor(vec2(base.x * uAspect, base.y) / sqrt(uAspect) * 900.0);
  float turn = grainHash(cell) * 6.28318530718;
  vec3 sum = vec3(0.0);
  vec3 weight = vec3(0.0);
  for (int j = 0; j < 30; j++) {
    int tap = split ? j / 3 : j;
    if (tap >= taps) { break; }
    int channel = split ? j - tap * 3 : -1;
    vec2 offset = vec2(0.0);
    if (tap > 0) {
      float angle = float(tap) * 2.39996323 + turn;
      float r = radius * sqrt((float(tap) - 0.5) / float(taps - 1));
      offset = vec2(cos(angle) * r / uAspect, sin(angle) * r);
    }
    float shift = channel == 0 ? 1.0 : (channel == 2 ? -1.0 : 0.0);
    vec3 c = backdrop(base + offset + chroma * shift, grain);
    float w = tap == 0 ? 2.0 : 1.0;
    if (channel < 0) {
      sum += c * w;
      weight += vec3(w);
    } else if (channel == 0) {
      sum.r += c.r * w;
      weight.r += w;
    } else if (channel == 1) {
      sum.g += c.g * w;
      weight.g += w;
    } else {
      sum.b += c.b * w;
      weight.b += w;
    }
  }
  return sum / weight;
}

/**
 * Depth and the Glass style's grain, over the finished surface. Depth bends
 * lightness, not hue: darks sink toward black, and the brightest light gathers
 * into a near-white core, so the image gets the deep shadow and luminous
 * centre of the references.
 */
vec3 finishSurface(vec3 col, vec2 uv) {
  if (uDepth <= 0.0 && uSurfaceGrain <= 0.0) { return col; }
  vec3 c = max(col, vec3(0.0));
  if (uDepth > 0.0) {
    // Brightness as the strongest channel, so a vivid red or blue keeps its
    // glow instead of counting as dark the way luminance would.
    float bright = max(max(c.r, c.g), max(c.b, 1.0e-4));
    float curved = pow(bright, 1.0 + 2.0 * uDepth) * (1.0 + 0.15 * uDepth);
    c *= curved / bright;
    c = mix(c, vec3(1.0), smoothstep(0.85, 1.15, curved) * 0.5 * uDepth);
  }
  if (uSurfaceGrain > 0.0) {
    // The same fixed grid as the light's grain, so it is the same size in
    // the preview and in a 4K export.
    vec2 cell = floor(vec2(uv.x * uAspect, uv.y) / sqrt(uAspect) * 900.0);
    c += vec3((grainHash(cell) - 0.5) * uSurfaceGrain);
  }
  return c;
}

void main() {
  vec2 uv = vUv;

  if (uStyle == 1 && uGlass < 0.5) {
    gl_FragColor = vec4(clamp(finishSurface(withIcon(lightField(uv), uv), uv), 0.0, 1.0), 1.0);
    return;
  }

  if (uGlass < 0.5) {
    gl_FragColor = vec4(clamp(finishSurface(withIcon(field(uv), uv), uv), 0.0, 1.0), 1.0);
    return;
  }
  float grain = uStyle == 1 ? lightGrain(uv) : 0.0;
${ribFieldBranch}

  // The rib coordinate runs through the same monotonic warp for every shape,
  // so rib widths vary without the centre lines moving.
  float glen = max(length(gt), 1.0e-4);
  vec2 dir = gt / glen;
  float g = warpX(t);
  float sx = g * uSlats;
  float idx = floor(sx);
  float u = fract(sx) * 2.0 - 1.0;
  float slatW = 1.0 / uSlats;
  float centerG = (idx + 0.5) * slatW;
  float halfW = slatW * 0.5;

  // Lens profile. Below 1 the displacement rises fast at the rib centre and
  // flattens at the edge, which reads as a soft bulge; above 1 it stays flat
  // through the centre and snaps at the edge, which reads as a crisp prism.
  // Sharpness therefore runs sub-linear -> super-linear, not the reverse.
  float power = mix(0.85, 2.6, uSharpness);
  float lens = sign(u) * pow(abs(u), power);

  // At Amount 0 the profile is linear and the reach is exactly one rib, so the
  // sampled point equals the shaded point and nothing is refracted. Raising
  // Amount widens the swath each rib compresses into itself, monotonically.
  float bend = mix(u, lens, uAmount);
  // One rib converted into uv length, plus a constant uv-space reach, so the
  // same Amount means the same refraction distance in every shape.
  float reach = halfW / glen + uAmount * 0.28;

  // Refraction runs along the rib normal only. The melt comes from the field's
  // own structure being sampled across a wide swath, never from a second
  // displacement along the rib axis.
  vec2 base = uv + dir * ((centerG - t) / glen + bend * reach);

  // Dispersion: each channel leaves the lens at its own angle, so the
  // separation grows toward the rib edges where the slope is steepest.
  // Channel-offset sampling can cancel colour as often as it splits it when
  // the offset is small, so hold it back cubically and let the fringe lead.
  // One sampling path for sharp and soft glass: a second copy of the scene
  // made the shader too slow to compile (the page did not load in 40 s).
  float disp = uIridescence * uIridescence * uIridescence * 0.11;
  vec2 chroma = dir * (bend * disp);
  vec3 col = sampleGlass(base, chroma, grain);

  if (uIridescence > 0.001) {
    // Prismatic fringe: the steeper the lens slope, the further the split
    // wavelengths travel apart, so the rib edges carry the spectrum.
    vec3 spectrum = 0.5 + 0.5 * cos(
      TAU * (vec3(0.0, 0.33, 0.67) + bend * 0.85 + 0.12)
    );
    // Normalise the tint to mean 1 so the fringe shifts hue without dimming
    // the artwork. Otherwise low Iridescence darkens before it separates, and
    // absolute channel spread dips before it climbs.
    vec3 tint = 0.5 + 1.05 * spectrum;
    tint /= max((tint.r + tint.g + tint.b) / 3.0, 1.0e-4);
    float fringe = pow(abs(u), 1.3) * pow(uIridescence, 0.85);
    col = mix(col, col * tint, fringe * 0.95);
  }

  // Rib seam: glass thins toward each rib edge, so the edge reads darker.
  // A high exponent confines the darkening to a narrow hard line; a low one
  // spreads it into a wide soft gradient.
  float edge = pow(abs(u), mix(1.1, 3.4, uSharpness));
  // Seam darkness scales the shade; capped short of black.
  float seam = mix(1.0, 0.46, min(edge * uSeam, 1.85));
  // Rib edge 0..1: 0 the dark seam, 1 the light edge, in between a mix of the
  // two. The ends keep their own branch so they stay exactly as before.
  if (uRibEdge >= 1.0) {
    // Light edge: a little shade toward the edge, then a fine bright line on
    // it, brighter on the lit side, tinted by the colour behind the glass.
    col *= mix(1.0, mix(1.0, 0.82, edge * uSeam), 0.25 + 0.75 * uAmount);
    float line = smoothstep(0.93, 1.0, u) + 0.35 * smoothstep(0.96, 1.0, -u);
    vec3 lit = min(mix(col * 2.0 + 0.15, vec3(1.0), 0.35), vec3(1.0));
    col = mix(col, lit, clamp(line, 0.0, 1.0) * (0.4 + 0.5 * uAmount));
  } else if (uRibEdge <= 0.0) {
    col *= mix(1.0, seam, 0.25 + 0.75 * uAmount);
  } else {
    vec3 darkEdge = col * mix(1.0, seam, 0.25 + 0.75 * uAmount);
    vec3 lightEdge = col * mix(1.0, mix(1.0, 0.82, edge * uSeam), 0.25 + 0.75 * uAmount);
    float lineMix = smoothstep(0.93, 1.0, u) + 0.35 * smoothstep(0.96, 1.0, -u);
    vec3 litMix = min(mix(lightEdge * 2.0 + 0.15, vec3(1.0), 0.35), vec3(1.0));
    lightEdge = mix(lightEdge, litMix, clamp(lineMix, 0.0, 1.0) * (0.4 + 0.5 * uAmount));
    col = mix(darkEdge, lightEdge, uRibEdge);
  }

  // The surface normal tilts across the rib, so it follows the rib normal too.
  vec3 n = normalize(vec3(dir * (u * 1.6), 1.0));
  vec3 h = normalize(normalize(vec3(-0.55, 0.30, 0.78)) + vec3(0.0, 0.0, 1.0));
  float ndh = max(dot(n, h), 0.0);
  // A tight specular core plus a broad sheen, so the highlight is a visible
  // band rather than a one-pixel sliver at high Sharpness.
  float core = pow(ndh, mix(6.0, 40.0, uSharpness));
  float sheen = pow(ndh, 2.0) * 0.45;
  float vgrad = smoothstep(1.0, 0.05, uv.y);
  float glare = (core + sheen) * vgrad * uGlare;

  gl_FragColor = vec4(clamp(finishSurface(applyGlare(col, glare), uv), 0.0, 1.0), 1.0);
}
`;
