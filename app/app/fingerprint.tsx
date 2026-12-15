'use client';
import { createElement } from 'react';
export type Genes = { minFlow: number; take: number; stop: number; maxHold: number };
export default function Fingerprint({ genes, still=false }: { genes?: Genes; still?: boolean }) {
  const {minFlow,stop,take,maxHold}=genes??{minFlow:.7,take:.008,stop:.0055,maxHold:120};
  return createElement('gene-art', {
    'aria-hidden':'true',
    lobes: Math.round(4 + (minFlow-.5)*16),
    twist:.4+maxHold/170,tube:Math.min(.31,.185+12*stop),depth:Math.min(.225,.11+7*take),
    ...(still?{still:''}:{})
  });
}
