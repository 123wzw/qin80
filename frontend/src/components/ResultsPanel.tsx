import { useMemo } from 'react';
import { useCircuitStore } from '../stores/circuitStore';

export default function ResultsPanel() {
  const { simulationResult, isSimulating, circuit } = useCircuitStore();

  const sortedProbs = useMemo(() => {
    if (!simulationResult) return [];
    return simulationResult.probabilities.slice(0, 20);
  }, [simulationResult]);

  const maxProb = useMemo(() => {
    return Math.max(...sortedProbs.map((p) => p.probability), 1e-10);
  }, [sortedProbs]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-quantum-border">
        <h2 className="text-sm font-semibold text-quantum-green">
          📊 Simulation Results
        </h2>
      </div>

      {isSimulating && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block w-12 h-12 border-4 border-quantum-cyan border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-slate-400">Simulating quantum state...</p>
            <p className="text-xs text-slate-500 mt-1">{circuit.numQubits} qubits = {2 ** circuit.numQubits} states</p>
          </div>
        </div>
      )}

      {!isSimulating && !simulationResult && (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="text-center">
            <div className="text-5xl mb-4">🔬</div>
            <p className="text-slate-500 text-sm">No simulation results yet</p>
            <p className="text-slate-600 text-xs mt-2">Click "Simulate" to run the circuit</p>
          </div>
        </div>
      )}

      {!isSimulating && simulationResult && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="panel p-2 text-center">
              <p className="text-xs text-slate-400">Time</p>
              <p className="text-quantum-cyan font-mono font-bold">
                {simulationResult.executionTimeMs.toFixed(1)}ms
              </p>
            </div>
            <div className="panel p-2 text-center">
              <p className="text-xs text-slate-400">Memory</p>
              <p className="text-quantum-purple font-mono font-bold">
                {simulationResult.memoryUsageMb}MB
              </p>
            </div>
            <div className="panel p-2 text-center">
              <p className="text-xs text-slate-400">States</p>
              <p className="text-quantum-amber font-mono font-bold">
                {simulationResult.probabilities.length}
              </p>
            </div>
          </div>

          <div className="panel p-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">Measurement Probabilities</h3>

            {sortedProbs.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">No non-zero probabilities</p>
            ) : (
              <div className="space-y-1.5">
                {sortedProbs.map((entry, idx) => {
                  const width = (entry.probability / maxProb) * 100;
                  const hue = (idx * 360) / sortedProbs.length;
                  return (
                    <div key={entry.basisState} className="group">
                      <div className="flex items-center gap-2 text-xs mb-0.5">
                        <span className="font-mono text-slate-300 w-20 shrink-0">
                          |{entry.label}⟩
                        </span>
                        <div className="flex-1 h-4 bg-quantum-bg rounded-sm overflow-hidden relative">
                          <div
                            className="h-full rounded-sm transition-all duration-500 group-hover:brightness-125"
                            style={{
                              width: `${width}%`,
                              background: `linear-gradient(90deg, hsl(${hue}, 80%, 50%), hsl(${hue + 30}, 80%, 60%))`,
                              boxShadow: `0 0 8px hsl(${hue}, 80%, 50%)`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-slate-400 w-16 text-right shrink-0">
                          {(entry.probability * 100).toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel p-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase mb-3">State Vector (|ψ⟩)</h3>
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-xs font-mono">
                <thead className="sticky top-0 bg-quantum-panel">
                  <tr className="text-slate-400">
                    <th className="text-left py-1 px-2">State</th>
                    <th className="text-left py-1 px-2">Amplitude</th>
                    <th className="text-right py-1 px-2">|α|²</th>
                  </tr>
                </thead>
                <tbody>
                  {simulationResult.probabilities.slice(0, 32).map((entry) => {
                    const amp = simulationResult.stateVector[entry.basisState];
                    return (
                      <tr key={entry.basisState} className="border-t border-quantum-border/50 hover:bg-quantum-bg/50">
                        <td className="py-1 px-2 text-quantum-cyan">|{entry.label}⟩</td>
                        <td className="py-1 px-2 text-slate-300">
                          {amp.real.toFixed(4)}{amp.imag >= 0 ? ' + ' : ' - '}{Math.abs(amp.imag).toFixed(4)}i
                        </td>
                        <td className="py-1 px-2 text-right text-quantum-amber">
                          {(entry.probability * 100).toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
