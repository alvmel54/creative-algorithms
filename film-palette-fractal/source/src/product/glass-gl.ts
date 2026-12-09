import type { GlassParams } from "./glass-params";
import { iconRect, type IconMask } from "./icon-mask";
import { LIGHT_MAX_TONES, lightGeometry } from "./light-field";
import {
  GLASS_MAX_STOPS,
  glassFragmentShader,
  glassVertexShader,
} from "./glass-shader";

type UniformMap = Readonly<{
  amount: WebGLUniformLocation | null;
  aspect: WebGLUniformLocation | null;
  grain: WebGLUniformLocation | null;
  toneCount: WebGLUniformLocation | null;
  blend: WebGLUniformLocation | null;
  lightCenter: WebGLUniformLocation | null;
  lightCore: WebGLUniformLocation | null;
  lightEdge: WebGLUniformLocation | null;
  lightLine: WebGLUniformLocation | null;
  lightNormal: WebGLUniformLocation | null;
  lightRadius: WebGLUniformLocation | null;
  lightSpread: WebGLUniformLocation | null;
  tone: WebGLUniformLocation | null;
  toneAt: WebGLUniformLocation | null;
  ribEdge: WebGLUniformLocation | null;
  depth: WebGLUniformLocation | null;
  softness: WebGLUniformLocation | null;
  seam: WebGLUniformLocation | null;
  icon: WebGLUniformLocation | null;
  iconOn: WebGLUniformLocation | null;
  iconRect: WebGLUniformLocation | null;
  iconMode: WebGLUniformLocation | null;
  iconOpacity: WebGLUniformLocation | null;
  iconLight: WebGLUniformLocation | null;
  surfaceGrain: WebGLUniformLocation | null;
  lineTone: WebGLUniformLocation | null;
  style: WebGLUniformLocation | null;
  glare: WebGLUniformLocation | null;
  glareBlend: WebGLUniformLocation | null;
  glass: WebGLUniformLocation | null;
  iridescence: WebGLUniformLocation | null;
  shape: WebGLUniformLocation | null;
  shapeAngle: WebGLUniformLocation | null;
  shapeFlow: WebGLUniformLocation | null;
  shapeOrigin: WebGLUniformLocation | null;
  sharpness: WebGLUniformLocation | null;
  slats: WebGLUniformLocation | null;
  stopColor: WebGLUniformLocation | null;
  stopCount: WebGLUniformLocation | null;
  stopPos: WebGLUniformLocation | null;
  stopWeight: WebGLUniformLocation | null;
}>;

export type GlassRenderer = Readonly<{
  canvas: HTMLCanvasElement;
  /**
   * `releaseContext` force-loses the WebGL context. Only a throwaway canvas may
   * do that: a lost context on a reused canvas cannot compile shaders again.
   */
  dispose: (releaseContext?: boolean) => void;
  /**
   * RGBA bytes of a rect of the last frame, in canvas pixels from the top
   * left. The drawing buffer is preserved, so this reads what is on screen.
   */
  readPixels: (x: number, y: number, width: number, height: number) => Uint8Array;
  render: (params: GlassParams, width: number, height: number) => void;
  /** The icon's silhouette, or null for none. Uploaded once per mask. */
  setIcon: (mask: IconMask | null) => void;
}>;

function compile(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create WebGL shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "unknown shader error";
    gl.deleteShader(shader);
    throw new Error(`Fractal glass shader failed to compile: ${log}`);
  }
  return shader;
}

/**
 * Creates the single-pass glass renderer. Program, buffer, and context live
 * outside React render so slider drags only upload uniforms and redraw.
 */
export function createGlassRenderer(
  canvas: HTMLCanvasElement,
): GlassRenderer | null {
  const context = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!context) return null;
  const gl: WebGLRenderingContext = context;

  const program = gl.createProgram();
  if (!program) return null;

  const vertex = compile(gl, gl.VERTEX_SHADER, glassVertexShader);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, glassFragmentShader);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? "unknown link error";
    gl.deleteProgram(program);
    throw new Error(`Fractal glass program failed to link: ${log}`);
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );

  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniforms: UniformMap = {
    amount: gl.getUniformLocation(program, "uAmount"),
    aspect: gl.getUniformLocation(program, "uAspect"),
    grain: gl.getUniformLocation(program, "uGrain"),
    toneCount: gl.getUniformLocation(program, "uToneCount"),
    blend: gl.getUniformLocation(program, "uBlend"),
    lightCenter: gl.getUniformLocation(program, "uLightCenter"),
    lightCore: gl.getUniformLocation(program, "uLightCore"),
    lightEdge: gl.getUniformLocation(program, "uLightEdge"),
    lightLine: gl.getUniformLocation(program, "uLightLine"),
    lightNormal: gl.getUniformLocation(program, "uLightNormal"),
    lightRadius: gl.getUniformLocation(program, "uLightRadius"),
    lightSpread: gl.getUniformLocation(program, "uLightSpread"),
    tone: gl.getUniformLocation(program, "uTone[0]"),
    toneAt: gl.getUniformLocation(program, "uToneAt[0]"),
    ribEdge: gl.getUniformLocation(program, "uRibEdge"),
    depth: gl.getUniformLocation(program, "uDepth"),
    softness: gl.getUniformLocation(program, "uSoftness"),
    seam: gl.getUniformLocation(program, "uSeam"),
    icon: gl.getUniformLocation(program, "uIcon"),
    iconOn: gl.getUniformLocation(program, "uIconOn"),
    iconRect: gl.getUniformLocation(program, "uIconRect"),
    iconMode: gl.getUniformLocation(program, "uIconMode"),
    iconOpacity: gl.getUniformLocation(program, "uIconOpacity"),
    iconLight: gl.getUniformLocation(program, "uIconLight"),
    surfaceGrain: gl.getUniformLocation(program, "uSurfaceGrain"),
    lineTone: gl.getUniformLocation(program, "uLineTone"),
    style: gl.getUniformLocation(program, "uStyle"),
    glare: gl.getUniformLocation(program, "uGlare"),
    glareBlend: gl.getUniformLocation(program, "uGlareBlend"),
    glass: gl.getUniformLocation(program, "uGlass"),
    iridescence: gl.getUniformLocation(program, "uIridescence"),
    shape: gl.getUniformLocation(program, "uShape"),
    shapeAngle: gl.getUniformLocation(program, "uShapeAngle"),
    shapeFlow: gl.getUniformLocation(program, "uShapeFlow"),
    shapeOrigin: gl.getUniformLocation(program, "uShapeOrigin"),
    sharpness: gl.getUniformLocation(program, "uSharpness"),
    slats: gl.getUniformLocation(program, "uSlats"),
    stopColor: gl.getUniformLocation(program, "uStopColor[0]"),
    stopCount: gl.getUniformLocation(program, "uStopCount"),
    stopPos: gl.getUniformLocation(program, "uStopPos[0]"),
    stopWeight: gl.getUniformLocation(program, "uStopWeight[0]"),
  };

  const colorData = new Float32Array(GLASS_MAX_STOPS * 3);
  const positionData = new Float32Array(GLASS_MAX_STOPS * 2);
  const weightData = new Float32Array(GLASS_MAX_STOPS);
  const toneData = new Float32Array(LIGHT_MAX_TONES * 3);
  const knotData = new Float32Array(LIGHT_MAX_TONES);

  // The icon silhouette lives on texture unit 0. NPOT textures in WebGL 1
  // need clamped edges and no mipmaps.
  const iconTexture = gl.createTexture();
  let iconMask: IconMask | null = null;
  gl.bindTexture(gl.TEXTURE_2D, iconTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));

  function setIcon(mask: IconMask | null): void {
    if (mask === iconMask) return;
    iconMask = mask;
    if (!mask) return;
    gl.bindTexture(gl.TEXTURE_2D, iconTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask.canvas as TexImageSource);
  }

  function render(params: GlassParams, width: number, height: number): void {
    const backingWidth = Math.max(1, Math.round(width));
    const backingHeight = Math.max(1, Math.round(height));
    if (canvas.width !== backingWidth) canvas.width = backingWidth;
    if (canvas.height !== backingHeight) canvas.height = backingHeight;

    const count = Math.min(params.colors.length, GLASS_MAX_STOPS);
    for (let index = 0; index < count; index += 1) {
      const color = params.colors[index]!;
      colorData[index * 3] = color[0];
      colorData[index * 3 + 1] = color[1];
      colorData[index * 3 + 2] = color[2];
      const point = params.positions[index] ?? { x: 0.5, y: 0.5 };
      positionData[index * 2] = point.x;
      positionData[index * 2 + 1] = point.y;
      weightData[index] = params.weights[index] ?? 1;
    }

    gl.viewport(0, 0, backingWidth, backingHeight);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.uniform3fv(uniforms.stopColor, colorData);
    gl.uniform2fv(uniforms.stopPos, positionData);
    gl.uniform1fv(uniforms.stopWeight, weightData);
    gl.uniform1i(uniforms.stopCount, count);
    gl.uniform1f(uniforms.glass, params.glassEnabled ? 1 : 0);
    gl.uniform1f(uniforms.amount, params.amount);
    gl.uniform1f(uniforms.slats, params.slats);
    gl.uniform1f(uniforms.iridescence, params.iridescence);
    gl.uniform1f(uniforms.sharpness, params.sharpness);
    gl.uniform1i(uniforms.shape, params.shape);
    gl.uniform1f(uniforms.shapeAngle, params.shapeAngle);
    gl.uniform1f(uniforms.shapeFlow, params.shapeFlow);
    gl.uniform2f(
      uniforms.shapeOrigin,
      params.shapeOrigin.x,
      params.shapeOrigin.y,
    );
    gl.uniform1f(uniforms.glare, params.glare);
    gl.uniform1i(uniforms.glareBlend, params.glareBlend);

    const aspect = backingWidth / backingHeight;
    gl.uniform1i(uniforms.style, params.style === "light" ? 1 : 0);
    gl.uniform1f(uniforms.aspect, aspect);
    gl.uniform1f(uniforms.ribEdge, params.ribEdge);
    gl.uniform1f(uniforms.depth, params.depth);
    gl.uniform1f(uniforms.softness, params.softness);
    gl.uniform1f(uniforms.seam, params.seam);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, iconTexture);
    gl.uniform1i(uniforms.icon, 0);
    gl.uniform1i(uniforms.iconOn, iconMask ? 1 : 0);
    if (iconMask) {
      const rect = iconRect(params.icon, iconMask, aspect);
      gl.uniform4f(uniforms.iconRect, rect.x, rect.y, rect.halfWidth, rect.halfHeight);
      gl.uniform1i(uniforms.iconMode, params.icon.mode);
      gl.uniform1f(uniforms.iconOpacity, params.icon.opacity);
      gl.uniform3f(uniforms.iconLight, ...params.iconLight);
    }
    gl.uniform1f(uniforms.surfaceGrain, params.surfaceGrain);
    if (params.style === "light") {
      params.tones.points.slice(0, LIGHT_MAX_TONES).forEach((point, index) => {
        toneData[index * 3] = point[0];
        toneData[index * 3 + 1] = point[1];
        toneData[index * 3 + 2] = point[2];
        knotData[index] = params.tones.knots[index] ?? 1;
      });
      const light = lightGeometry(params.light, aspect);
      gl.uniform3fv(uniforms.tone, toneData);
      gl.uniform1fv(uniforms.toneAt, knotData);
      gl.uniform3f(uniforms.lineTone, ...params.tones.line);
      gl.uniform2f(uniforms.lightCenter, light.center.x, light.center.y);
      gl.uniform2f(uniforms.lightNormal, light.normal.x, light.normal.y);
      gl.uniform1f(uniforms.lightRadius, light.radius);
      gl.uniform1f(uniforms.lightSpread, light.spreadWidth);
      gl.uniform1f(uniforms.lightEdge, light.edgeWidth);
      gl.uniform1f(uniforms.lightCore, light.coreWidth);
      gl.uniform1f(uniforms.lightLine, light.line);
      gl.uniform1f(uniforms.grain, light.grain);
      gl.uniform1i(uniforms.toneCount, Math.min(params.tones.points.length, LIGHT_MAX_TONES));
      gl.uniform1f(uniforms.blend, params.light.blend);
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function dispose(releaseContext = false): void {
    gl.deleteBuffer(buffer);
    gl.deleteTexture(iconTexture);
    gl.deleteProgram(program);
    if (releaseContext) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }

  function readPixels(x: number, y: number, width: number, height: number): Uint8Array {
    const left = Math.max(0, Math.floor(x));
    const top = Math.max(0, Math.floor(y));
    const w = Math.max(0, Math.min(canvas.width, Math.ceil(x + width)) - left);
    const h = Math.max(0, Math.min(canvas.height, Math.ceil(y + height)) - top);
    const out = new Uint8Array(w * h * 4);
    if (w === 0 || h === 0) return out;
    // GL rows run bottom-up; only which pixels are read matters here.
    gl.readPixels(left, canvas.height - top - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  return { canvas, dispose, readPixels, render, setIcon };
}
