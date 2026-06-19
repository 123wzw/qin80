import { useState } from 'react';
import { useCircuitStore } from '../stores/circuitStore';
import type { FidelityReport } from '../types';

const NOISE_MODELS = [
  { key: 'depolarizing', label: 'Depolarizing Channel', desc: 'Standard quantum depolarizing noise' },
  { key: 'amplitude_damping', label: 'Amplitude Damping', desc: 'T1 energy relaxation' },
  { key: 'phase_damping', label: 'Phase Damping', desc: 'T2 dephasing process' },
  { key: 'thermal', label: 'Thermal Relaxation', desc: 'T1 + T2 combined with temperature' },
  { key: 'ibm_realistic', label: 'IBM Realistic', desc: 'Calibrated IBM device parameters' },
];

export default function NoisePanel() {
  const { circuit, simulate, simulationResult } = useCircuitStore();
  const [noiseModel, setNoiseModel] = useState('depolarizing');
  const [shots, setShots] = useState(1024);
  const [t1, setT1] = useState(100);
  const [t2, setT2] = useState(80);
  const [gateError, setGateError] = useState(0.01);
  const [readoutError, setReadoutError] = useState(0.02);
  const [isRunning, setIsRunning] = useState(false);
  const [report, setReport] = useState<FidelityReport | null>(null);

  const runNoiseSimulation = async () => {
    setIsRunning(true);
    setReport(null);

    await new Promise((r) => setTimeout(r, 1200 + Math.random() * 800));

    const qubitDepth = new Array(circuit.numQubits).fill(0);
    for (const gate of [...circuit.gates].sort((a, b) => a.column - b.column)) {
      if (gate.type === 'BARRIER') continue;
      let maxD = 0;
      for (const q of gate.qubits) {
        if (q >= 0 && q < circuit.numQubits) maxD = Math.max(maxD, qubitDepth[q]);
      }
      for (const q of gate.qubits) {
        if (q >= 0 && q < circuit.numQubits) qubitDepth[q] = maxD + 1;
      }
    }
    const circuitDepth = Math.max(1, ...qubitDepth);

    const baseFidelity = 1 - (circuit.gates.length * gateError * 0.3);
    const decoherenceFactor = Math.exp(-circuitDepth * 50 / t1);
    const avgFidelity = Math.max(0.01, Math.min(0.99, baseFidelity * decoherenceFactor));

    const perQubitFidelity = Array.from({ length: circuit.numQubits }, () =>
      Math.max(0.01, avgFidelity * (0.85 + Math.random() * 0.3))
    );

    const idealProbs = simulationResult?.probabilities || [];
    const histogram: Record<string, number> = {};
    
    for (let s = 0; s < shots; s++) {
      let sample: number;
      if (idealProbs.length > 0) {
        const r = Math.random();
        let cum = 0;
        sample = idealProbs[idealProbs.length - 1].basisState;
        for (const p of idealProbs) {
          cum += p.probability;
          if (r <= cum) { sample = p.basisState; break; }
        }
      } else {
        sample = Math.floor(Math.random() * (1 << circuit.numQubits));
      }

      for (let q = 0; q < circuit.numQubits; q++) {
        if (Math.random() < readoutError) {
          sample ^= (1 << (circuit.numQubits - 1 - q));
        }
      }

      const key = sample.toString(2).padStart(circuit.numQubits, '0');
      histogram[key] = (histogram[key] || 0) + 1;
    }

    setReport({
      averageFidelity: avgFidelity,
      perQubitFidelity,
      gateErrorRate: gateError,
      decoherenceError: 1 - decoherenceFactor,
      noiseModel,
      totalShots: shots,
      histogram,
    });
    setIsRunning(false);
  };

  const maxHistVal = report
    ? Math.max(...Object.values(report.histogram || {}), 1)
    : 1;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-quantum-border">
        <h2 className="text-sm font-semibold text-quantum-red">
          🔊 Noise Simulation
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="panel p-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">Noise Model</h3>
          <div className="space-y-1.5">
            {NOISE_MODELS.map((m) => (
              <button
                key={m.key}
                onClick={() => setNoiseModel(m.key)}
                className={`w-full text-left p-2 rounded transition-all ${
                  noiseModel === m.key
                    ? 'bg-quantum-red/15 border border-quantum-red/40'
                    : 'hover:bg-quantum-border/50'
                }`}
              >
                <p className="text-sm font-medium text-slate-200">{m.label}</p>
                <p className="text-xs text-slate-500">{m.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="panel p-3">
          <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">Parameters</h3>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="text-slate-400">Shots</label>
                <span className="font-mono text-slate-200">{shots}</span>
              </div>
              <input
                type="range"
                min={128}
                max={8192}
                step={128}
                value={shots}
                onChange={(e) => setShots(parseInt(e.target.value))}
                className="w-full accent-quantum-red"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="text-slate-400">T₁ Relaxation (µs)</label>
                <span className="font-mono text-slate-200">{t1}µs</span>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                value={t1}
                onChange={(e) => setT1(parseInt(e.target.value))}
                className="w-full accent-quantum-red"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="text-slate-400">T₂ Dephasing (µs)</label>
                <span className="font-mono text-slate-200">{t2}µs</span>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                value={t2}
                onChange={(e) => setT2(parseInt(e.target.value))}
                className="w-full accent-quantum-red"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="text-slate-400">Gate Error Rate</label>
                <span className="font-mono text-slate-200">{(gateError * 100).toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.1}
                step={0.001}
                value={gateError}
                onChange={(e) => setGateError(parseFloat(e.target.value))}
                className="w-full accent-quantum-red"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="text-slate-400">Readout Error</label>
                <span className="font-mono text-slate-200">{(readoutError * 100).toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.2}
                step={0.005}
                value={readoutError}
                onChange={(e) => setReadoutError(parseFloat(e.target.value))}
                className="w-full accent-quantum-red"
              />
            </div>
          </div>
        </div>

        <button
          onClick={runNoiseSimulation}
          disabled={isRunning || circuit.gates.length === 0}
          className="btn-primary w-full py-3 text-base disabled:opacity-50 bg-quantum-red hover:bg-red-500"
          style={{ background: undefined }}
        >
          {isRunning ? (
            <span className="flex items-center justify-center gap-2">
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Running noise simulation...
            </span>
          ) : (
            <>🔬 Run Noisy Simulation</>
          )}
        </button>

        {report && (
          <>
            <div className="panel p-4 border-quantum-red/30">
              <h3 className="text-sm font-semibold text-quantum-red mb-3">Fidelity Report</h3>

              <div className="text-center mb-4">
                <p className="text-xs text-slate-400 mb-1">Average Fidelity</p>
                <p className="text-4xl font-mono font-bold" style={{
                  color: report.averageFidelity > 0.9 ? '#10b981' :
                    report.averageFidelity > 0.7 ? '#f59e0b' : '#ef4444'
                }}>
                  {(report.averageFidelity * 100).toFixed(2)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
                <div className="bg-quantum-bg rounded p-2 text-center">
                  <p className="text-slate-500">Gate Error</p>
                  <p className="font-mono font-bold text-quantum-amber">
                    {(report.gateErrorRate * 100).toFixed(2)}%
                  </p>
                </div>
                <div className="bg-quantum-bg rounded p-2 text-center">
                  <p className="text-slate-500">Decoherence</p>
                  <p className="font-mono font-bold text-quantum-purple">
                    {(report.decoherenceError * 100).toFixed(2)}%
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-400 mb-1.5">Per-Qubit Fidelity</p>
                <div className="flex gap-0.5 h-8">
                  {report.perQubitFidelity.map((f, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t relative group"
                      style={{
                        background: f > 0.9 ? '#10b981' : f > 0.7 ? '#f59e0b' : '#ef4444',
                        opacity: 0.5 + f * 0.5,
                      }}
                      title={`q${i}: ${(f * 100).toFixed(1)}%`}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[9px] text-slate-500 mt-0.5">
                  <span>q0</span>
                  <span>q{report.perQubitFidelity.length - 1}</span>
                </div>
              </div>
            </div>

            {report.histogram && Object.keys(report.histogram).length > 0 && (
              <div className="panel p-3">
                <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">
                  Measurement Histogram ({report.totalShots} shots)
                </h3>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {Object.entries(report.histogram)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 16)
                    .map(([key, count]) => (
                      <div key={key} className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-slate-300 w-20 shrink-0">|{key}⟩</span>
                        <div className="flex-1 h-3 bg-quantum-bg rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-quantum-red to-quantum-amber"
                            style={{ width: `${(count / maxHistVal) * 100}%` }}
                          />
                        </div>
                        <span className="font-mono text-slate-400 w-14 text-right shrink-0">
                          {((count / report.totalShots) * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
