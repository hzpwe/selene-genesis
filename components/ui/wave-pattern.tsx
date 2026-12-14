'use client';
// Цветные волны: несколько светящихся синусоид, переплетающихся в одну ленту, с разведением цвета по краям.
// Чистый WebGL2, без библиотек. Параметры как у Colorful Wave Pattern (dhileepkumargm, 21st.dev).
import { useEffect, useRef } from 'react';

export type WaveParams = { amplitude: number; frequency: number; waveCount: number; brightness: number; colorSeparation: number; speed: number };
export const WAVE_DEFAULTS: WaveParams = { amplitude: 0.02, frequency: 2, waveCount: 6, brightness: 0.001, colorSeparation: 0.05, speed: 1 };

const VERT = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime;
uniform float uAmp, uFreq, uBright, uSep; uniform int uCount;
uniform vec3 uC0, uC1, uC2;
out vec4 frag;
float line(vec2 uv, float i, float shift){
  // Каждая волна чуть шире предыдущей и сдвинута по фазе, вместе они плетут ленту
  float amp = uAmp * (1.0 + i * 1.45);
  float y = sin(uv.x * uFreq + uTime * (0.55 + i * 0.07) + i * 1.31) * amp
          + sin(uv.x * uFreq * 0.47 - uTime * 0.21 + i * 0.6) * amp * 0.6
          + 0.14 * cos(uv.x * 0.85 + uTime * 0.08) - 0.05 * uv.x * uv.x;
  return uBright / max(abs(uv.y - y - shift), 1e-4);
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  uv.y -= 0.18;
  vec3 col = vec3(0.0);
  for (int k = 0; k < 12; k++){
    if (k >= uCount) break;
    float i = float(k);
    col += uC0 * line(uv, i,  uSep);
    col += uC1 * line(uv, i,  0.0);
    col += uC2 * line(uv, i, -uSep);
  }
  col = 1.0 - exp(-col * 1.6);                 // мягкий потолок яркости
  float vig = smoothstep(1.9, 0.35, length(uv * vec2(0.62, 1.0)));
  frag = vec4(col * vig, 1.0);
}`;

const hex = (h: string) => { const v = parseInt(h.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };

export default function WavePattern({ params, colors = ['#FFB3E1', '#A8F5DE', '#C7B8FF'], className = '' }: { params?: Partial<WaveParams>; colors?: [string, string, string] | string[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pRef = useRef({ ...WAVE_DEFAULTS, ...params }); pRef.current = { ...WAVE_DEFAULTS, ...params };
  useEffect(() => {
    const cv = ref.current!; const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false });
    if (!gl) return;
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram()!; const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return; }
    const L = (n: string) => gl.getUniformLocation(pr, n);
    const U = { res: L('uRes'), time: L('uTime'), amp: L('uAmp'), freq: L('uFreq'), bright: L('uBright'), sep: L('uSep'), count: L('uCount'), c0: L('uC0'), c1: L('uC1'), c2: L('uC2') };
    const vao = gl.createVertexArray();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5); const w = Math.max(1, cv.clientWidth * d | 0), h = Math.max(1, cv.clientHeight * d | 0); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
    const ro = new ResizeObserver(size); ro.observe(cv); size();
    const t0 = performance.now(); let raf = 0;
    const paint = () => {
      const p = pRef.current, t = reduce ? 6 : (performance.now() - t0) / 1000 * p.speed;
      gl.useProgram(pr); gl.bindVertexArray(vao); gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.res, cv.width, cv.height); gl.uniform1f(U.time, t);
      gl.uniform1f(U.amp, p.amplitude); gl.uniform1f(U.freq, p.frequency); gl.uniform1f(U.bright, p.brightness); gl.uniform1f(U.sep, p.colorSeparation); gl.uniform1i(U.count, Math.round(p.waveCount));
      gl.uniform3fv(U.c0, hex(colors[0])); gl.uniform3fv(U.c1, hex(colors[1])); gl.uniform3fv(U.c2, hex(colors[2]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = () => { raf = 0; paint(); if (!document.hidden && !reduce) raf = requestAnimationFrame(loop); };
    const wake = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', wake);
    paint(); wake();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', wake); gl.deleteVertexArray(vao); gl.deleteProgram(pr); };
  }, [colors.join()]);
  return <canvas ref={ref} aria-hidden="true" className={className} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', background: '#010202' }} />;
}
