import { useCircuitStore } from '../stores/circuitStore';
import { GATE_LIBRARY } from '../types';
import { estimateGateCount } from '../utils/topology';

export default function PropertiesPanel() {
  const { circuit, selectedGateId, updateGate, removeGate, addSubCircuit, applySubCircuit } = useCircuitStore();
  const selectedGate = circuit.gates.find((g) => g.id === selectedGateId);
  const gateInfo = selectedGate ? GATE_LIBRARY.find((g) => g.type === selectedGate.type) : null;
  const stats = estimateGateCount(circuit);

  const subCircuitNames = Object.keys(circuit.subCircuits);
  const [newSubName, setNewSubName] = useStateSafe('');
  const [newSubQubits, setNewSubQubits] = useStateSafe(2);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-quantum-border">
        <h2 className="text-sm font-semibold text-quantum-purple text-glow-purple">
          ⚙️ Circuit Properties
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <div className="panel p-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase mb-2">Statistics</h3>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-slate-500">Qubits</span>
              <p className="text-quantum-cyan font-mono text-lg font-bold">{circuit.numQubits}</p>
            </div>
            <div>
              <span className="text-slate-500">Cl. bits</span>
              <p className="text-quantum-purple font-mono text-lg font-bold">{circuit.numClbits}</p>
            </div>
            <div>
              <span className="text-slate-500">Total gates</span>
              <p className="text-white font-mono text-lg font-bold">{stats.total}</p>
            </div>
            <div>
              <span className="text-slate-500">Depth</span>
              <p className="text-quantum-amber font-mono text-lg font-bold">{stats.depth}</p>
            </div>
            <div className="col-span-2 flex justify-between text-sm">
              <span className="text-slate-500">Single-qubit</span>
              <span className="text-slate-300 font-mono">{stats.single}</span>
            </div>
            <div className="col-span-2 flex justify-between text-sm">
              <span className="text-slate-500">Multi-qubit</span>
              <span className="text-slate-300 font-mono">{stats.multi}</span>
            </div>
          </div>
        </div>

        {selectedGate && gateInfo && (
          <div className="panel p-3 ring-1 ring-quantum-cyan/30">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold" style={{ color: gateInfo.color }}>
                {gateInfo.label} Gate
              </h3>
              <button onClick={() => removeGate(selectedGate.id)} className="btn-danger text-xs py-0.5 px-2">
                Delete
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Qubits</label>
                <div className="flex gap-1 flex-wrap">
                  {selectedGate.qubits.map((q, i) => (
                    <select
                      key={i}
                      className="input-field py-1 text-xs"
                      value={q}
                      onChange={(e) => {
                        const newQubits = [...selectedGate.qubits];
                        newQubits[i] = parseInt(e.target.value);
                        updateGate(selectedGate.id, { qubits: newQubits });
                      }}
                    >
                      {Array.from({ length: circuit.numQubits }).map((_, idx) => (
                        <option key={idx} value={idx}>q{idx}</option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Column</label>
                <input
                  type="number"
                  className="input-field w-full py-1 text-xs"
                  value={selectedGate.column}
                  onChange={(e) => updateGate(selectedGate.id, { column: parseInt(e.target.value) || 0 })}
                />
              </div>

              {gateInfo.hasParams && gateInfo.paramNames && (
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Parameters</label>
                  <div className="space-y-2">
                    {gateInfo.paramNames.map((name, i) => (
                      <div key={name}>
                        <div className="flex justify-between text-xs mb-0.5">
                          <span className="font-mono text-slate-300">{name}</span>
                          <span className="text-slate-500">{((selectedGate.parameters?.[i] ?? 0) / Math.PI).toFixed(3)}π</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.PI * 2}
                          step={0.01}
                          value={selectedGate.parameters?.[i] ?? 0}
                          onChange={(e) => {
                            const params = [...(selectedGate.parameters ?? gateInfo.paramNames!.map(() => 0))];
                            params[i] = parseFloat(e.target.value);
                            updateGate(selectedGate.id, { parameters: params });
                          }}
                          className="w-full accent-quantum-cyan"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-xs text-slate-500 pt-2 border-t border-quantum-border">
                {gateInfo.description}
              </div>
            </div>
          </div>
        )}

        {!selectedGate && (
          <div className="panel p-4 text-center">
            <div className="text-3xl mb-2">👆</div>
            <p className="text-sm text-slate-500">Click a gate on the canvas to edit its properties</p>
          </div>
        )}

        <div className="panel p-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">Sub-Circuits</h3>

          <div className="space-y-3">
            {subCircuitNames.length === 0 ? (
              <p className="text-xs text-slate-500">No sub-circuits defined yet</p>
            ) : (
              <div className="space-y-2">
                {subCircuitNames.map((name) => {
                  const sub = circuit.subCircuits[name];
                  return (
                    <div key={name} className="flex items-center justify-between bg-quantum-bg p-2 rounded text-xs">
                      <div>
                        <span className="font-mono text-quantum-cyan">{name}</span>
                        <span className="text-slate-500 ml-2">({sub?.numQubits || 0} qubits)</span>
                      </div>
                      <button
                        onClick={() => applySubCircuit(name, Array.from({ length: sub?.numQubits || 0 }, (_, i) => i))}
                        className="btn-secondary text-xs py-0.5 px-2"
                      >
                        Apply
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-quantum-border space-y-2">
              <input
                type="text"
                placeholder="Sub-circuit name"
                className="input-field w-full py-1 text-xs"
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={10}
                  placeholder="Qubits"
                  className="input-field flex-1 py-1 text-xs"
                  value={newSubQubits}
                  onChange={(e) => setNewSubQubits(parseInt(e.target.value) || 1)}
                />
                <button
                  onClick={() => {
                    if (newSubName.trim()) {
                      addSubCircuit(newSubName.trim(), newSubQubits);
                      setNewSubName('');
                    }
                  }}
                  className="btn-primary text-xs py-1 px-3"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState as useStateSafe } from 'react';
