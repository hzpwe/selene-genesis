'use client';
// Sign-in / sign-up screen: a WebGL field of opal dots that wakes from the center, and a glass card.
// Pure view: all actions come from props (Privy lives in the cabinet page).
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type Props = {
  onGoogle: () => void; onX: () => void; onWallet: () => void;
  onEmail: (email: string) => Promise<void> | void; onCode: (code: string) => Promise<void> | void;
  onDemo?: () => void; busy?: string | null; stage?: string | null; err?: string; codeSent?: string | null; brand?: string;
};

function DotField() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!; let raf = 0, live = true;
    let renderer:THREE.WebGLRenderer; try{renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });}catch{return;}
    const dpr = Math.min(2, devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight);
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Opal palette of SELENE: pink, mint, lilac, peach, pearl
    const C = [[255, 179, 225], [168, 245, 222], [199, 184, 255], [255, 210, 168], [237, 234, 246], [199, 184, 255]].map(c => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255));
    const uniforms = {
      u_time: { value: 0 }, u_resolution: { value: new THREE.Vector2(innerWidth * dpr, innerHeight * dpr) },
      u_opacities: { value: [0.15, 0.15, 0.2, 0.3, 0.3, 0.45, 0.6, 0.6, 0.85, 1.0] }, u_colors: { value: C },
      u_total_size: { value: 18.0 * dpr }, u_dot_size: { value: 3.0 * dpr }, u_mouse: { value: new THREE.Vector2(-1e4, -1e4) },
    };
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, uniforms,
      vertexShader: `precision mediump float; uniform vec2 u_resolution; out vec2 fragCoord;
        void main(){ gl_Position = vec4(position, 1.0); fragCoord = (position.xy + 1.0) * 0.5 * u_resolution; fragCoord.y = u_resolution.y - fragCoord.y; }`,
      fragmentShader: `precision mediump float; in vec2 fragCoord;
        uniform float u_time; uniform float u_opacities[10]; uniform vec3 u_colors[6]; uniform float u_total_size; uniform float u_dot_size; uniform vec2 u_resolution; uniform vec2 u_mouse;
        out vec4 fragColor; float PHI = 1.61803398874989484820459;
        float random(vec2 xy){ return fract(tan(distance(xy * PHI, xy) * 0.5) * xy.x); }
        void main(){
          vec2 st = fragCoord.xy;
          st.x -= abs(floor((mod(u_resolution.x, u_total_size) - u_dot_size) * 0.5));
          st.y -= abs(floor((mod(u_resolution.y, u_total_size) - u_dot_size) * 0.5));
          float opacity = step(0.0, st.x) * step(0.0, st.y);
          vec2 st2 = vec2(int(st.x / u_total_size), int(st.y / u_total_size));
          float frequency = 4.0, show_offset = random(st2);
          float rand = random(st2 * floor((u_time / frequency) + show_offset + frequency));
          opacity *= u_opacities[int(rand * 10.0)];
          opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.x / u_total_size));
          opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.y / u_total_size));
          vec3 color = u_colors[int(show_offset * 6.0)];
          vec2 center_grid = u_resolution / 2.0 / u_total_size;
          float d = distance(center_grid, st2);
          float t0 = d * 0.01 + random(st2) * 0.15;
          opacity *= step(t0, u_time * 3.0);
          opacity *= clamp((1.0 - step(t0 + 0.1, u_time * 3.0)) * 1.25, 1.0, 1.25);
          // a slow wave from the center and a glow under the cursor
          float wave = 0.65 + 0.35 * sin(d * 0.35 - u_time * 1.6);
          float m = 1.0 + 1.6 * exp(-distance(fragCoord.xy, u_mouse) / (140.0 * u_total_size / 18.0));
          fragColor = vec4(color, clamp(opacity * wave * m, 0.0, 1.0)); fragColor.rgb *= fragColor.a;
        }`,
    });
    const geometry = new THREE.PlaneGeometry(2, 2); scene.add(new THREE.Mesh(geometry, material));
    const t0 = performance.now();
    const tick = () => { if (!live) return; uniforms.u_time.value = (performance.now() - t0) / 1000 * (reduce ? .3 : 1); renderer.render(scene, camera); raf = requestAnimationFrame(tick); };
    tick();
    const resize = () => { renderer.setSize(innerWidth, innerHeight); uniforms.u_resolution.value.set(innerWidth * dpr, innerHeight * dpr); };
    const move = (e: PointerEvent) => uniforms.u_mouse.value.set(e.clientX * dpr, e.clientY * dpr);
    addEventListener('resize', resize); addEventListener('pointermove', move);
    return () => { live = false; cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('pointermove', move); renderer.dispose(); geometry.dispose(); material.dispose(); };
  }, []);
  return <canvas ref={ref} className="au-dots" aria-hidden="true" />;
}

const G = <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>;
const X = <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>;
const W = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2M3 9h15a3 3 0 0 0-3-3H6" /></svg>;

const STEPS = [['verify', 'Verifying your sign-in'], ['wallet', 'Creating your Solana wallet'], ['agent', 'Waking your agent']];
// While Privy finishes the sign-in and the wallet is created: a living orb and three steps
function Waking({ stage, brand }: { stage: string; brand: string }) {
  const at = Math.max(0, STEPS.findIndex(s => s[0] === stage));
  const [sec, setSec] = useState(0);
  useEffect(() => { const iv = setInterval(() => setSec(s => s + 1), 1000); return () => clearInterval(iv); }, []);
  return <div className="au-card au-wake" role="status" aria-live="polite">
    <div className="wk-orb" aria-hidden="true"><i /><i /><i /><b /></div>
    <h1>{at === 2 ? 'Almost there' : `Opening ${brand}`}</h1>
    <ol className="wk-steps">{STEPS.map(([k, t], i) => <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''}>
      <span className="wk-dot">{i < at ? <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}</span>{t}{i === at && <em className="wk-ell" aria-hidden="true"><i /><i /><i /></em>}
    </li>)}</ol>
    <div className="wk-bar" aria-hidden="true"><i style={{ width: `${((at + .6) / STEPS.length) * 100}%` }} /></div>
    <p className="au-foot">{sec > 8 ? 'Creating a wallet can take a few seconds. Do not close the page.' : 'Your keys stay with you. No funds move.'}</p>
  </div>;
}

export default function ModernLoginSignup({ onGoogle, onX, onWallet, onEmail, onCode, onDemo, busy, stage, err, codeSent, brand = 'SELENE' }: Props) {
  const [isLogin, setIsLogin] = useState(true), [email, setEmail] = useState(''), [code, setCode] = useState('');
  const off = !!busy;
  return (
    <div className="au">
      <a href="/" className="return-home">← Overview</a><DotField />
      <div className="au-vignette" aria-hidden="true" />
      {stage ? <Waking stage={stage} brand={brand} /> : <div className="au-card" key={isLogin ? 'in' : 'up'}>
        <div className="au-logo" aria-hidden="true"><i /></div>
        <h1>{isLogin ? `Enter ${brand}` : 'Create your agent'}</h1>
        <p className="au-sub">{isLogin ? 'Sign in to Selene.' : 'One click. A Solana wallet is created for you inside.'}</p>
        {!codeSent ? <form className="au-form" onSubmit={e => { e.preventDefault(); if (email) onEmail(email.trim()); }}>
          <input type="email" required placeholder="name@email.com" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email" disabled={off} />
          <button className="au-main" disabled={off}>{busy === 'email' ? 'Sending code…' : isLogin ? 'Continue with Email' : 'Sign up with Email'}</button>
        </form> : <form className="au-form" onSubmit={e => { e.preventDefault(); if (code) onCode(code.trim()); }}>
          <p className="au-sub">We sent a 6-digit code to <b>{codeSent}</b></p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Code from email" className="au-code" disabled={off} autoFocus />
          <button className="au-main" disabled={off || code.length < 6}>{busy === 'code' ? 'Checking…' : 'Confirm'}</button>
        </form>}
        <div className="au-sep"><span>or</span></div>
        <button className="au-social" onClick={onGoogle} disabled={off}>{G}{busy === 'google' ? 'Opening Google…' : `${isLogin ? 'Continue' : 'Sign up'} with Google`}</button>
        <button className="au-social" onClick={onX} disabled={off}>{X}{busy === 'twitter' ? 'Opening X…' : `${isLogin ? 'Continue' : 'Sign up'} with X`}</button>
        <button className="au-social" onClick={onWallet} disabled={off}>{W}{busy === 'wallet' ? 'Waiting for wallet…' : 'Connect Solana wallet'}</button>
        {err && <p className="au-err" role="alert">{err}</p>}
        <div className="au-switch">{isLogin ? 'New here? ' : 'Already have an agent? '}<button onClick={() => setIsLogin(!isLogin)}>{isLogin ? 'Sign up' : 'Sign in'}</button></div>
        {onDemo && <button className="au-demo" onClick={onDemo}>Try the demo without an account</button>}
        <p className="au-foot">All trades are simulated. Your wallet keys stay with you.<br />Data by CoinGecko API.</p>
      </div>}
    </div>
  );
}
