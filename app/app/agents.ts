// Paper terminal settings and visual nodes of the agent preview.
export const DEF = {
  size: 0.15,
  maxPos: 4,
  budget: 1,
  dayLoss: 0.4,
  stop: 15,
  l1x: 1.25,
  l1p: 40,
  trail: 15,
  holdMinutes: 3,
  minMcap: 5000,
  maxMcap: 25000,
};
export const NEURONS = [
  { id: 'flow', name: 'Flow', color: '#ff9bd2', shape: 'wave' },
  { id: 'prior', name: 'Style', color: '#c8f04a', shape: 'bars' },
  { id: 'risk', name: 'Risk', color: '#5fe3a8', shape: 'hex' },
  { id: 'replay', name: 'Replay', color: '#4a8cff', shape: 'ring' },
  { id: 'memory', name: 'Memory', color: '#4ad2ff', shape: 'radar' },
  { id: 'genes', name: 'Genes', color: '#a066ff', shape: 'helix' },
].map((n) => ({ ...n, id: n.id as NeuronId, live: true }));
export const DEF_ON = { flow: true, prior: true, risk: true, replay: true, memory: true, genes: true };
export type NeuronId = keyof typeof DEF_ON;
export type Fire = { from: NeuronId | 'core'; to: NeuronId | 'core'; tone?: 'ok' | 'bad' | 'warn' };
