import { useState } from 'react';
import { GATE_LIBRARY, type GateType, type GateInfo } from '../types';

interface Props {
  onDragStart?: (gateType: GateType) => void;
}

const CATEGORIES: { key: 'single' | 'multi' | 'measure' | 'other'; label: string }[] = [
  { key: 'single', label: 'Single-Qubit Gates' },
  { key: 'multi', label: 'Multi-Qubit Gates' },
  { key: 'measure', label: 'Measurement' },
  { key: 'other', label: 'Other' },
];

export default function GateLibrary() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    single: true,
    multi: true,
    measure: true,
    other: false,
  });

  const handleDragStart = (e: React.DragEvent, gate: GateInfo) => {
    e.dataTransfer.setData('gateType', gate.type);
    e.dataTransfer.setData('gateInfo', JSON.stringify(gate));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="w-56 border-r border-quantum-border bg-quantum-panel/50 flex flex-col overflow-hidden shrink-0">
      <div className="p-3 border-b border-quantum-border">
        <h2 className="text-sm font-semibold text-quantum-cyan text-glow-cyan flex items-center gap-2">
          <span>⚛️</span>
          Gate Library
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {CATEGORIES.map((cat) => {
          const gates = GATE_LIBRARY.filter((g) => g.category === cat.key);
          if (gates.length === 0) return null;

          return (
            <div key={cat.key} className="rounded-md overflow-hidden">
              <button
                onClick={() => setExpanded((e) => ({ ...e, [cat.key]: !e[cat.key] }))}
                className="w-full px-2 py-1.5 text-left text-xs font-medium text-slate-300 hover:bg-quantum-border flex items-center justify-between"
              >
                <span>{cat.label}</span>
                <span className="text-slate-500">{expanded[cat.key] ? '▾' : '▸'}</span>
              </button>

              {expanded[cat.key] && (
                <div className="grid grid-cols-3 gap-1.5 p-2">
                  {gates.map((gate) => (
                    <div
                      key={gate.type}
                      draggable
                      onDragStart={(e) => handleDragStart(e, gate)}
                      className="gate-block gate-block-hover h-10 text-xs"
                      style={{
                        backgroundColor: gate.color + '20',
                        borderColor: gate.color,
                        color: gate.color,
                      }}
                      title={gate.description}
                    >
                      {gate.symbol}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div className="mt-4 p-3 rounded-md bg-quantum-bg border border-quantum-border">
          <p className="text-xs text-slate-400 leading-relaxed">
            💡 <span className="text-quantum-cyan">Drag</span> gates onto qubit lines.
            <br />
            Click a gate to edit properties.
            <br />
            Press <kbd className="px-1 bg-quantum-border rounded text-slate-300">Del</kbd> to remove.
          </p>
        </div>
      </div>
    </aside>
  );
}
