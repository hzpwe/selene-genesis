// Server-awarded research XP. Preserve previously earned balances.
export const need=(level:number)=>20*level*(level-1);
export function levelOf(xp: number) {
  xp=Number.isFinite(xp)?Math.max(0,xp):0; const l=Math.floor((1+Math.sqrt(1+xp/5))/2);
  const a = need(l), b = need(l + 1);
  return { level: l, into: xp - a, span: b - a, next: b };
}

export type Skin = { id: string; name: string; lvl: number; core: number[][]; glow: string; about: string };
export const SKINS: Skin[] = [
  { id: 'opal', name: 'Opal', lvl: 1, glow: '#c7b8ff', about: 'The first glass. Pearl light.', core: [[255, 179, 225], [168, 245, 222], [199, 184, 255], [255, 210, 168]] },
  { id: 'abyss', name: 'Abyss', lvl: 2, glow: '#4ad2ff', about: 'Deep water, cold blue pulse.', core: [[74, 210, 255], [60, 120, 255], [160, 240, 255], [40, 80, 200]] },
  { id: 'venom', name: 'Venom', lvl: 3, glow: '#c8f04a', about: 'Acid green. Bites first.', core: [[200, 240, 74], [95, 227, 168], [240, 255, 140], [40, 180, 110]] },
  { id: 'ember', name: 'Ember', lvl: 4, glow: '#ff7a4a', about: 'A burning core that never cools.', core: [[255, 122, 74], [255, 200, 90], [255, 80, 120], [255, 235, 180]] },
  { id: 'aurum', name: 'Aurum', lvl: 6, glow: '#ffd36a', about: 'Liquid gold. For those who stayed.', core: [[255, 211, 106], [255, 240, 190], [220, 160, 60], [255, 190, 120]] },
  { id: 'prism', name: 'Prism', lvl: 8, glow: '#ff5ae0', about: 'Every color at once. The rarest mind.', core: [[255, 90, 224], [90, 200, 255], [200, 255, 90], [255, 200, 70]] },
];
export const skin = (id?: string) => SKINS.find(s => s.id === id) || SKINS[0];

export const cleanName = (s: string) => String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 20);
// Axiom-style tiny numbers: 0.0004 → 0.0₃4 (count of zeros after the dot in subscript)
const SUB = '₀₁₂₃₄₅₆₇₈₉';
export function tiny(v: number, d = 3) {
  const a = Math.abs(v);
  if (a === 0 || a >= 0.001) return a.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const s = a.toFixed(12).split('.')[1], z = s.match(/^0*/)![0].length;
  return `0.0${String(z).split('').map(c => SUB[+c]).join('')}${s.slice(z, z + 2).replace(/0+$/, '') || '0'}`;
}
