import { useState } from 'react';
import Fingerprint, { type Genes } from './fingerprint';
type Candidate = { genes: Genes; parents: number[]; net: number; trades: number };
export type Tree = { rounds: Candidate[][]; round: number; rank: number };
export default function Evolution({ tree }: { tree: Tree }) {
  const { rounds } = tree;
  const [selected, pick] = useState([tree.round, tree.rank]);
  const [round, rank] = selected;
  const node = rounds[round][rank];
  const active = new Set<string>();
  function mark(r: number, k: number) {
    const key = r + '-' + k;
    if (active.has(key)) return;
    active.add(key);
    for (const parent of rounds[r][k].parents) mark(r - 1, parent);
  }
  mark(round, rank);
  const x = (r: number) => 45 + (810 * r) / Math.max(1, rounds.length - 1);
  const y = (r: number, k: number) =>
    164 + (k - (rounds[r].length - 1) / 2) * Math.min(38, 260 / Math.max(1, rounds[r].length - 1));
  return (
    <div className="genealogy">
      <div className="branches">
        <svg viewBox="0 0 900 350" aria-label="Strategy ancestry">
          {rounds.map((group, r) =>
            group.map((n, k) =>
              n.parents.map((parent) => {
                const a = x(r - 1),
                  b = x(r),
                  u = y(r - 1, parent),
                  v = y(r, k);
                const lit = active.has(r + '-' + k);
                return (
                  <path
                    key={parent}
                    d={`M${a} ${u} C${a + 55} ${u},${b - 55} ${v},${b} ${v}`}
                    fill="none"
                    stroke={lit ? '#c2aeff' : '#494457'}
                    strokeWidth={lit ? 2.2 : 1.2}
                  />
                );
              }),
            ),
          )}
          {rounds.map((group, r) => (
            <g key={r}>
              <text x={x(r)} y="341" textAnchor="middle" fill="#aaa3bc" fontSize="14">
                R{r + 1}
              </text>
              {group.map((n, k) => {
                const chosen = r === round && rank === k;
                const lit = active.has(r + '-' + k);
                return (
                  <g
                    className="gene-dot"
                    role="button"
                    aria-label={`Round ${r + 1}, strategy ${k + 1}`}
                    aria-pressed={chosen}
                    tabIndex={0}
                    key={k}
                    transform={`translate(${x(r)},${y(r, k)})`}
                    onClick={() => pick([r, k])}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        pick([r, k]);
                      }
                    }}
                  >
                    <circle r="18" fill="transparent" />
                    <circle
                      r={chosen ? 16 : 10}
                      fill={lit ? '#49366d' : '#17151f'}
                      stroke={lit ? '#d1c1ff' : '#666076'}
                    />
                    {Array.from({ length: 7 }, (_, i) => (
                      <ellipse
                        key={i}
                        rx={chosen ? 14 : 8}
                        ry={2 + n.genes.stop * 220}
                        transform={`rotate(${i * (18 + n.genes.minFlow * 10)})`}
                        fill="none"
                        stroke={lit ? '#dacfff' : '#9990a9'}
                        strokeWidth=".65"
                      />
                    ))}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>
      <aside>
        <small>
          Round {round + 1} / {rounds.length} · Strategy {rank + 1}
        </small>
        <Fingerprint genes={node.genes} />
        <strong>{(node.net * 100).toFixed(2)}%</strong>
        <p>Validation · {node.trades} trades</p>
        <p>
          Stop {(node.genes.stop * 100).toFixed(2)}% · Target {(node.genes.take * 100).toFixed(2)}%
        </p>
        <button
          disabled={round === tree.round && rank === tree.rank}
          onClick={() => pick([tree.round, tree.rank])}
        >
          {round === tree.round && rank === tree.rank ? 'Selected for testing' : 'Show selected strategy'}
        </button>
      </aside>
    </div>
  );
}
