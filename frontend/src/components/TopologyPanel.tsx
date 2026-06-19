import { useState, useMemo } from 'react';
import { useCircuitStore } from '../stores/circuitStore';
import { IBM_DEVICE_TOPOLOGIES, validateCircuitAgainstTopology } from '../utils/topology';
import type { DeviceTopology } from '../types';

export default function TopologyPanel() {
  const { circuit } = useCircuitStore();
  const [selectedTopology, setSelectedTopology] = useState<DeviceTopology>(IBM_DEVICE_TOPOLOGIES[0]);

  const validation = useMemo(
    () => validateCircuitAgainstTopology(circuit, selectedTopology),
    [circuit, selectedTopology]
  );

  const nodePositions = useMemo(() => {
    const n = selectedTopology.numQubits;
    const cols = Math.ceil(Math.sqrt(n * 1.5));
    const rows = Math.ceil(n / cols);
    const positions: Record<number, { x: number; y: number }> = {};
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      positions[i] = {
        x: 40 + col * 56 + (row % 2) * 28,
        y: 30 + row * 56,
      };
    }
    return positions;
  }, [selectedTopology]);

  const width = useMemo(() => {
    const cols = Math.ceil(Math.sqrt(selectedTopology.numQubits * 1.5));
    return 60 + cols * 56 + 40;
  }, [selectedTopology]);

  const height = useMemo(() => {
    const cols = Math.ceil(Math.sqrt(selectedTopology.numQubits * 1.5));
    const rows = Math.ceil(selectedTopology.numQubits / cols);
    return 50 + rows * 56;
  }, [selectedTopology]);

  const usedQubits = useMemo(() => {
    const set = new Set<number>();
    for (const g of circuit.gates) for (const q of g.qubits) set.add(q);
    return set;
  }, [circuit]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-quantum-border">
        <h2 className="text-sm font-semibold text-quantum-pink">
          🔗 Device Topology
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <label className="text-xs text-slate-400 block mb-1.5">Select Backend</label>
          <select
            className="input-field w-full py-2 text-sm"
            value={selectedTopology.name}
            onChange={(e) => {
              const t = IBM_DEVICE_TOPOLOGIES.find((x) => x.name === e.target.value);
              if (t) setSelectedTopology(t);
            }}
          >
            {IBM_DEVICE_TOPOLOGIES.map((t) => (
              <option key={t.name} value={t.name}>{t.name}</option>
            ))}
          </select>
        </div>

        <div className="panel p-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Qubits</span>
              <p className="text-quantum-cyan font-mono font-bold text-base">{selectedTopology.numQubits}</p>
            </div>
            <div>
              <span className="text-slate-500">Edges</span>
              <p className="text-quantum-purple font-mono font-bold text-base">{selectedTopology.edges.length}</p>
            </div>
          </div>
        </div>

        <div className="panel p-2 overflow-auto">
          <svg width={width} height={height} className="mx-auto">
            {selectedTopology.edges.map(([a, b], i) => {
              const pa = nodePositions[a];
              const pb = nodePositions[b];
              if (!pa || !pb) return null;
              const used = usedQubits.has(a) && usedQubits.has(b);
              return (
                <line
                  key={i}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke={used ? '#00d4ff' : '#374151'}
                  strokeWidth={used ? 2.5 : 1.5}
                  strokeOpacity={used ? 0.9 : 0.5}
                />
              );
            })}
            {Object.entries(nodePositions).map(([idxStr, pos]) => {
              const idx = parseInt(idxStr);
              const used = usedQubits.has(idx);
              const t1 = selectedTopology.t1Times?.[idx];
              return (
                <g key={idx}>
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={18}
                    fill={used ? '#00d4ff30' : '#1e2d4a'}
                    stroke={used ? '#00d4ff' : '#475569'}
                    strokeWidth={used ? 2 : 1}
                  />
                  <text
                    x={pos.x}
                    y={pos.y + 1}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="text-xs font-mono"
                    fill={used ? '#00d4ff' : '#94a3b8'}
                    fontWeight="bold"
                  >
                    {idx}
                  </text>
                  {t1 && (
                    <text
                      x={pos.x}
                      y={pos.y + 30}
                      textAnchor="middle"
                      className="text-[9px] font-mono"
                      fill="#64748b"
                    >
                      T1:{t1.toFixed(0)}µs
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div className="flex justify-center gap-4 mt-2 text-[10px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-quantum-cyan/30 border border-quantum-cyan" />
              Used by circuit
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-quantum-border border border-slate-600" />
              Available
            </span>
          </div>
        </div>

        <div className={`panel p-3 ${validation.valid ? 'border-quantum-green/40' : 'border-quantum-red/40'}`}>
          <div className="flex items-center gap-2 mb-2">
            {validation.valid ? (
              <>
                <span className="text-lg">✅</span>
                <span className="text-sm font-semibold text-quantum-green">Circuit is compatible</span>
              </>
            ) : (
              <>
                <span className="text-lg">❌</span>
                <span className="text-sm font-semibold text-quantum-red">Validation failed</span>
              </>
            )}
          </div>

          {validation.errors.length > 0 && (
            <div className="space-y-1 mb-2">
              {validation.errors.map((e, i) => (
                <p key={i} className="text-xs text-quantum-red bg-quantum-red/10 px-2 py-1 rounded">
                  ⚠ {e}
                </p>
              ))}
            </div>
          )}

          {validation.warnings.length > 0 && (
            <div className="space-y-1">
              {validation.warnings.slice(0, 5).map((e, i) => (
                <p key={i} className="text-xs text-quantum-amber bg-quantum-amber/10 px-2 py-1 rounded">
                  ⚠ {e}
                </p>
              ))}
              {validation.warnings.length > 5 && (
                <p className="text-xs text-slate-500">+ {validation.warnings.length - 5} more warnings...</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
