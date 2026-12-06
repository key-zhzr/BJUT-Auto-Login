const TOTAL_DURATION_MS = 617;
const MIN_HOLD_MS = 160;
const MAX_HOLD_MS = 12000;
const MAX_WEBGL_SLOTS = 2;

const VERTEX_SHADER = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_position.x * 0.5 + 0.5, 0.5 - a_position.y * 0.5);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Faithful WebGL port of FlClash / prism_ui InkSparkle shader (shaders/ink_sparkle.frag).
// Outputs premultiplied RGBA directly for gl.disable(gl.BLEND) + premultipliedAlpha: true.
const FRAGMENT_SHADER = `
precision mediump float;
varying vec2 v_uv;
uniform vec2 u_resolution;
uniform vec4 u_color;
uniform vec3 u_sparkle_color;
uniform vec2 u_touch;
uniform vec2 u_center;
uniform float u_max_radius;
uniform float u_radius_scale;
uniform float u_alpha;
uniform float u_sparkle_alpha;
uniform vec3 u_turbulence;
uniform vec4 u_rotate;
uniform float u_seed;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  float d = dot(p3, p3.yzx * 11.37 + 7.13);
  vec3 q = fract(p3 * 3.17 + fract(d));
  return fract((q.x + q.y) * q.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(mod(i, 256.0));
  float b = hash12(mod(i + vec2(1.0, 0.0), 256.0));
  float c = hash12(mod(i + vec2(0.0, 1.0), 256.0));
  float d = hash12(mod(i + vec2(1.0, 1.0), 256.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 rotate2d(vec2 p, vec4 r) {
  return vec2(p.x * r.x + p.y * r.y, p.x * r.z + p.y * r.w);
}

void main() {
  vec2 p = v_uv * u_resolution;
  float maxR = max(u_max_radius, 1.0);
  float dist = length(p - u_center) / maxR;
  float touchDist = length(p - u_touch) / maxR;
  float r = max(u_radius_scale, 0.001);

  vec2 np = rotate2d(p * 0.028, u_rotate);
  vec2 np2 = rotate2d(p * 0.052, vec4(u_rotate.x, -u_rotate.y, -u_rotate.z, u_rotate.w));
  float nCloud1 = valueNoise(np * 1.45 + u_turbulence.xy * 1.15 + u_seed);
  float nCloud2 = valueNoise(np2 * 2.7 - u_turbulence.yx * 0.85 + u_seed * 1.7);
  float turbulenceCloud = 0.65 * nCloud1 + 0.35 * nCloud2;

  float waveTurbulence = (turbulenceCloud - 0.5) * 0.10;
  float warpedDist = dist + waveTurbulence * (0.45 + 0.55 * smoothstep(0.08, 0.9, r));

  float ringWidth = mix(0.32, 0.24, r);
  float fillMask = 1.0 - smoothstep(r - ringWidth, r + 0.04, warpedDist);
  float touchBloom = (1.0 - smoothstep(0.0, 0.28 + 0.22 * r, touchDist)) * 0.18 * (1.0 - smoothstep(0.2, 0.85, r));
  fillMask = clamp(fillMask + touchBloom, 0.0, 1.0);

  float edgeMask = smoothstep(r - ringWidth * 1.25, r - 0.02, warpedDist)
    * (1.0 - smoothstep(r - 0.015, r + 0.05, warpedDist));

  // Two rotated layers of dense, ultra-fine jittered circular micro-sparkle pinpoints.
  vec2 g1 = rotate2d(p * 0.48, u_rotate) + vec2(u_turbulence.z * 0.65, -u_turbulence.z * 0.48);
  vec2 cell1 = mod(floor(g1), 256.0);
  vec2 jitter1 = vec2(hash12(cell1 + u_seed), hash12(cell1 + u_seed + 4.37)) * 0.56 + 0.22;
  float circle1 = 1.0 - smoothstep(0.19 * 0.30, 0.19, length(fract(g1) - jitter1));
  float twinkle1 = 0.5 + 0.5 * sin(hash12(cell1 + u_seed + 1.91) * 6.28318 + u_turbulence.z * 3.4);
  float dot1 = circle1 * smoothstep(0.30, 0.88, twinkle1 * (0.48 + 0.52 * turbulenceCloud));

  vec2 g2 = rotate2d(p * 0.74, vec4(u_rotate.x, -u_rotate.y, -u_rotate.z, u_rotate.w)) + vec2(-u_turbulence.z * 0.52, u_turbulence.z * 0.72);
  vec2 cell2 = mod(floor(g2), 256.0);
  vec2 jitter2 = vec2(hash12(cell2 + u_seed + 2.71), hash12(cell2 + u_seed + 7.08)) * 0.56 + 0.22;
  float circle2 = 1.0 - smoothstep(0.21 * 0.30, 0.21, length(fract(g2) - jitter2));
  float twinkle2 = 0.5 + 0.5 * sin(hash12(cell2 + u_seed + 4.62) * 6.28318 + u_turbulence.z * 4.6);
  float dot2 = circle2 * smoothstep(0.28, 0.86, twinkle2 * (0.48 + 0.52 * turbulenceCloud));

  float sparkleDots = clamp(dot1 * 0.92 + dot2 * 0.78, 0.0, 1.0);
  float sparkleMask = sparkleDots * (edgeMask * 1.55 + fillMask * (0.34 + 0.52 * turbulenceCloud)) * u_sparkle_alpha;

  float baseWave = (fillMask * (0.56 + 0.24 * turbulenceCloud) + edgeMask * 0.34) * u_alpha;
  float waveAlpha = u_color.a * baseWave;
  float sparkleAlphaOut = u_color.a * sparkleMask * 1.65;
  float finalAlpha = clamp(waveAlpha + sparkleAlphaOut, 0.0, 0.68);
  float sparkleMix = clamp(sparkleAlphaOut / max(finalAlpha, 0.0001), 0.0, 1.0);
  vec3 finalRgb = mix(u_color.rgb, u_sparkle_color, sparkleMix * 0.9);
  gl_FragColor = vec4(finalRgb * finalAlpha, finalAlpha);
}
`;

interface SparklePalette {
  base: [number, number, number, number];
  sparkle: [number, number, number];
}

interface SparkleUniforms {
  resolution: WebGLUniformLocation | null;
  color: WebGLUniformLocation | null;
  sparkleColor: WebGLUniformLocation | null;
  touch: WebGLUniformLocation | null;
  center: WebGLUniformLocation | null;
  maxRadius: WebGLUniformLocation | null;
  radiusScale: WebGLUniformLocation | null;
  alpha: WebGLUniformLocation | null;
  sparkleAlpha: WebGLUniformLocation | null;
  turbulence: WebGLUniformLocation | null;
  rotate: WebGLUniformLocation | null;
  seed: WebGLUniformLocation | null;
}

interface WebGLSlot {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  posLoc: number;
  uniforms: SparkleUniforms;
  activeStop: (() => void) | null;
  lastUsedAt: number;
}

interface ActiveInkSparkle {
  pointerId: number;
  release: () => void;
  stop: () => void;
}

const webglPool: WebGLSlot[] = [];
const activeSparklesByHost = new WeakMap<HTMLElement, ActiveInkSparkle[]>();

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeFastOutSlowIn(t: number): number {
  const x = clamp(t, 0, 1);
  // Cubic-bezier(0.4, 0.0, 0.2, 1.0) crisp fast-out approximation.
  const inv = 1 - x;
  return 1 - inv * inv * inv * (1 - 0.15 * x);
}

function resolveSparkleColor(host: HTMLElement): SparklePalette {
  const isMobileAboutFlatRow = host.matches('body:not(.is-desktop) #settings-about .settings-about-actions > .btn');
  const isSolidFill = !isMobileAboutFlatRow && host.matches('.btn-primary, .btn-danger-solid, .page-circle-btn-primary');
  if (isSolidFill) {
    return { base: [1, 1, 1, 0.24], sparkle: [1, 1, 1] };
  }
  const dark = document.documentElement.dataset.colorScheme === 'dark';
  return dark
    ? { base: [0.88, 0.94, 1, 0.18], sparkle: [1, 1, 1] }
    : { base: [0.09, 0.16, 0.3, 0.16], sparkle: [0.05, 0.12, 0.28] };
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function acquireWebGLSlot(): WebGLSlot | null {
  const existingIdle = webglPool.find(slot => slot.activeStop === null && !slot.gl.isContextLost());
  if (existingIdle) return existingIdle;

  if (webglPool.length < MAX_WEBGL_SLOTS) {
    const canvas = document.createElement('canvas');
    canvas.className = 'press-sparkle-canvas';
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });
    if (!gl) return null;
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      return null;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'a_position');
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.disable(gl.BLEND);

    const slot: WebGLSlot = {
      canvas,
      gl,
      program,
      buffer,
      posLoc,
      uniforms: {
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        color: gl.getUniformLocation(program, 'u_color'),
        sparkleColor: gl.getUniformLocation(program, 'u_sparkle_color'),
        touch: gl.getUniformLocation(program, 'u_touch'),
        center: gl.getUniformLocation(program, 'u_center'),
        maxRadius: gl.getUniformLocation(program, 'u_max_radius'),
        radiusScale: gl.getUniformLocation(program, 'u_radius_scale'),
        alpha: gl.getUniformLocation(program, 'u_alpha'),
        sparkleAlpha: gl.getUniformLocation(program, 'u_sparkle_alpha'),
        turbulence: gl.getUniformLocation(program, 'u_turbulence'),
        rotate: gl.getUniformLocation(program, 'u_rotate'),
        seed: gl.getUniformLocation(program, 'u_seed'),
      },
      activeStop: null,
      lastUsedAt: performance.now(),
    };
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      slot.activeStop?.();
    });
    webglPool.push(slot);
    return slot;
  }

  let oldest: WebGLSlot | null = null;
  for (const slot of webglPool) {
    if (!slot.gl.isContextLost() && (!oldest || slot.lastUsedAt < oldest.lastUsedAt)) {
      oldest = slot;
    }
  }
  if (oldest) {
    oldest.activeStop?.();
    return oldest;
  }
  return null;
}

function drawCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  originX: number,
  originY: number,
  maxRadius: number,
  radiusScale: number,
  alpha: number,
  sparkleAlpha: number,
  palette: SparklePalette,
  elapsedSec: number,
  seed: number,
): void {
  ctx.clearRect(0, 0, w, h);
  const drift = Math.min(radiusScale * 2, 1);
  const cx = lerp(originX, w * 0.5, drift);
  const cy = lerp(originY, h * 0.5, drift);
  const radius = Math.max(4, maxRadius * radiusScale);

  const [r, g, b, a] = palette.base;
  const rgb = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;
  const grad = ctx.createRadialGradient(cx, cy, Math.max(1, radius * 0.14), cx, cy, radius);
  grad.addColorStop(0, `rgba(${rgb}, ${(a * 0.64 * alpha).toFixed(3)})`);
  grad.addColorStop(0.78, `rgba(${rgb}, ${(a * 0.78 * alpha).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  if (sparkleAlpha > 0.02) {
    const [sr, sg, sb] = palette.sparkle;
    const srgb = `${Math.round(sr * 255)}, ${Math.round(sg * 255)}, ${Math.round(sb * 255)}`;
    const dots = 48;
    const seedSalt = Math.round(seed * 17);
    ctx.fillStyle = `rgba(${srgb}, ${clamp(a * 1.35 * sparkleAlpha, 0, 0.72).toFixed(3)})`;
    for (let i = 0; i < dots; i += 1) {
      const ang = (i / dots) * Math.PI * 2 + seed * 0.63 + elapsedSec * 0.85 + (i % 3) * 0.35;
      const dist = radius * (0.35 + ((seedSalt + i * 37) % 29) / 42);
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist;
      ctx.fillRect(sx - 0.75, sy - 0.75, 1.5, 1.5);
    }
  }
}

export function spawnInkSparkle(
  host: HTMLElement,
  clientX: number,
  clientY: number,
  pointerId: number,
): void {
  const rect = host.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const isOriginUnset = clientX === 0 && clientY === 0;
  const originX = isOriginUnset ? rect.width / 2 : clamp(clientX - rect.left, 0, rect.width);
  const originY = isOriginUnset ? rect.height / 2 : clamp(clientY - rect.top, 0, rect.height);
  const maxRadius = Math.hypot(
    Math.max(originX, rect.width - originX),
    Math.max(originY, rect.height - originY),
  ) * 1.12;

  if (getComputedStyle(host).position === 'static') {
    host.classList.add('is-ripple-rel');
  }

  let rippleLayer = host.querySelector<HTMLElement>(':scope > .press-ripple-host');
  if (!rippleLayer) {
    rippleLayer = document.createElement('span');
    rippleLayer.className = 'press-ripple-host';
    rippleLayer.setAttribute('aria-hidden', 'true');
    host.append(rippleLayer);
  }
  rippleLayer.dataset.pressEffect = 'sparkle';

  const slot = acquireWebGLSlot();
  const canvas = slot ? slot.canvas : document.createElement('canvas');
  canvas.className = 'press-sparkle-canvas';
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelW = Math.max(1, Math.round(rect.width * dpr));
  const pixelH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx2d = slot ? null : canvas.getContext('2d');
  if (ctx2d) {
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  rippleLayer.append(canvas);

  const palette = resolveSparkleColor(host);
  const seed = Math.random() * 9.5 + 0.25;
  const startedAt = performance.now();
  let releasedAt: number | null = null;
  let rafId: number | null = null;
  let cleaned = false;

  const list = activeSparklesByHost.get(host) ?? [];
  if (!activeSparklesByHost.has(host)) activeSparklesByHost.set(host, list);

  const release = () => {
    if (releasedAt !== null) return;
    releasedAt = Math.max(startedAt + MIN_HOLD_MS, performance.now());
  };

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('pointerup', onRelease);
    window.removeEventListener('pointercancel', onRelease);
    window.removeEventListener('blur', release);
    host.removeEventListener('pointerleave', onLeave);
    if (slot && slot.activeStop === cleanup) {
      if (!slot.gl.isContextLost()) {
        slot.gl.clearColor(0, 0, 0, 0);
        slot.gl.clear(slot.gl.COLOR_BUFFER_BIT);
      }
      slot.activeStop = null;
    }
    canvas.remove();
    const currentList = activeSparklesByHost.get(host);
    if (currentList) {
      const idx = currentList.indexOf(entry);
      if (idx >= 0) currentList.splice(idx, 1);
    }
    if (rippleLayer && rippleLayer.childElementCount === 0) {
      delete rippleLayer.dataset.pressEffect;
      rippleLayer.remove();
    }
  };

  if (slot) {
    slot.activeStop = cleanup;
    slot.lastUsedAt = startedAt;
  }

  const entry: ActiveInkSparkle = {
    pointerId,
    release,
    stop: cleanup,
  };
  list.push(entry);

  const renderFrame = (now: number) => {
    if (cleaned || !canvas.isConnected) {
      cleanup();
      return;
    }
    const elapsedMs = Math.max(0, now - startedAt);
    if (releasedAt === null && elapsedMs >= MAX_HOLD_MS) {
      release();
    }
    const elapsedSec = elapsedMs / 1000;
    const expandT = clamp(elapsedMs / (TOTAL_DURATION_MS * 0.72), 0, 1);
    const radiusScale = lerp(0.16, 1.0, easeFastOutSlowIn(expandT));
    const drift = Math.min(radiusScale * 2, 1);
    const centerX = lerp(originX, rect.width * 0.5, drift);
    const centerY = lerp(originY, rect.height * 0.5, drift);

    const fadeInAlpha = clamp(0.42 + (elapsedMs / 70) * 0.58, 0, 1);
    let fadeOutAlpha = 1;
    let sparkleFadeOut = 0.88 + 0.12 * Math.sin(elapsedSec * 5.2);
    if (releasedAt !== null && now > releasedAt) {
      const decayElapsed = now - releasedAt;
      const decayMs = TOTAL_DURATION_MS * 0.6;
      const decayT = clamp(decayElapsed / decayMs, 0, 1);
      fadeOutAlpha = 1 - decayT;
      sparkleFadeOut = 1 - clamp(decayElapsed / (TOTAL_DURATION_MS * 0.5), 0, 1);
      if (decayT >= 1) {
        cleanup();
        return;
      }
    }
    const alpha = fadeInAlpha * fadeOutAlpha;
    const sparkleAlpha = fadeInAlpha * sparkleFadeOut;

    if (slot && !slot.gl.isContextLost()) {
      const { gl, program, buffer, posLoc, uniforms } = slot;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (posLoc >= 0) {
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      }
      gl.uniform2f(uniforms.resolution, rect.width, rect.height);
      gl.uniform4f(uniforms.color, palette.base[0], palette.base[1], palette.base[2], palette.base[3]);
      gl.uniform3f(uniforms.sparkleColor, palette.sparkle[0], palette.sparkle[1], palette.sparkle[2]);
      gl.uniform2f(uniforms.touch, originX, originY);
      gl.uniform2f(uniforms.center, centerX, centerY);
      gl.uniform1f(uniforms.maxRadius, maxRadius);
      gl.uniform1f(uniforms.radiusScale, radiusScale);
      gl.uniform1f(uniforms.alpha, alpha);
      gl.uniform1f(uniforms.sparkleAlpha, sparkleAlpha);
      const phi = Math.PI * 0.0078125 * elapsedSec * 6;
      gl.uniform3f(uniforms.turbulence, Math.cos(elapsedSec * 0.8), Math.sin(elapsedSec * 0.8), elapsedSec * 1.5);
      gl.uniform4f(uniforms.rotate, Math.cos(phi), -Math.sin(phi), Math.sin(phi), Math.cos(phi));
      gl.uniform1f(uniforms.seed, seed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (ctx2d) {
      drawCanvas2DFallback(
        ctx2d,
        rect.width,
        rect.height,
        originX,
        originY,
        maxRadius,
        radiusScale,
        alpha,
        sparkleAlpha,
        palette,
        elapsedSec,
        seed,
      );
    }

    rafId = requestAnimationFrame(renderFrame);
  };

  const onRelease = (event: PointerEvent) => {
    if (event.pointerId === pointerId) release();
  };

  const onLeave = (event: PointerEvent) => {
    if (event.pointerId === pointerId && event.pointerType === 'mouse') {
      release();
    }
  };

  window.addEventListener('pointerup', onRelease);
  window.addEventListener('pointercancel', onRelease);
  window.addEventListener('blur', release);
  host.addEventListener('pointerleave', onLeave);
  renderFrame(startedAt);
}
