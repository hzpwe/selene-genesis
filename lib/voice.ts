'use client';
// Selene's voice in the browser: idle lines every 45–120 s, event lines with a cooldown.
import { PHRASES, phrase } from './phrases';

const KEY = 'selene:voice';
const bags: Record<string, number[]> = {};
let audio: HTMLAudioElement | null = null;
let lastEvent = 0;
let idleTimer: any = null;

export const voiceOn = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

function next(cat: string) {
  const n = PHRASES[cat]?.length || 0;
  if (!n) return null;
  if (!bags[cat]?.length) bags[cat] = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
  return `${cat}-${bags[cat].pop()}`;
}

export function say(cat: string, force = false) {
  if (typeof window === 'undefined' || (!force && !voiceOn())) return;
  if (audio && !audio.paused) return; // never talk over herself
  if (cat !== 'idle' && !force && Date.now() - lastEvent < 8000) return;
  const k = next(cat);
  if (!k) return;
  if (cat !== 'idle') lastEvent = Date.now();
  audio = new Audio(`/api/voice?k=${k}`);
  audio.volume = 0.85;
  audio.onplay = () => window.dispatchEvent(new CustomEvent('voice:speak', { detail: true }));
  audio.onended = audio.onerror = () => window.dispatchEvent(new CustomEvent('voice:speak', { detail: false }));
  audio.play().catch(() => {
    const line=phrase(k);
    if(!line||!voiceOn()||!('speechSynthesis' in window)||speechSynthesis.speaking)return;
    const voice=new SpeechSynthesisUtterance(line);
    voice.lang='en-US';
    voice.onstart=()=>window.dispatchEvent(new CustomEvent('voice:speak',{detail:true}));
    voice.onend=voice.onerror=()=>window.dispatchEvent(new CustomEvent('voice:speak',{detail:false}));
    speechSynthesis.speak(voice);
  });
}

function idle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (document.visibilityState === 'visible') say('idle'); idle(); }, 45000 + Math.random() * 75000);
}

export function setVoice(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  if (on) { say('hello', true); idle(); } else { audio?.pause(); window.speechSynthesis?.cancel();clearTimeout(idleTimer);window.dispatchEvent(new CustomEvent('voice:speak',{detail:false})); }
}

export function startVoice() { if (voiceOn()) idle(); }

// Map a journal line to what she says.
export function voiceFromLog(text: string, c = '') {
  const t = text.toLowerCase();
  if (/^(на наблюдение|watching)/.test(t)) return say('found');
  if (/^(снял|dropped)/.test(t)) return say('reject');
  if (/^(вход в|entered|bought)/.test(t)) return say('buy');
  if (/^(продал|резкий рост|sold|spike)/.test(t)) return say(c === 'bad' ? 'loss' : 'win');
  if (/^(стоп по|разработчик продаёт|крупный сброс|из пула|вышел из|stop|trailing stop|developer is selling|big dump|liquidity left|time exit)/.test(t)) return say(c === 'ok' ? 'win' : 'loss');
}
