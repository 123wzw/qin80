import { useState } from 'react';
import { useCircuitStore } from '../stores/circuitStore';
import { circuitToQASM, circuitToQiskit, qasmToCircuit } from '../utils/qasm';

type RightPanel = 'properties' | 'results' | 'code' | 'topology' | 'optimizer' | 'noise' | 'qml' | 'qec' | 'vqe';

interface Props {
  rightPanel: RightPanel;
  setRightPanel: (p: RightPanel) => void;
}

export default function Toolbar({ rightPanel, setRightPanel }: Props) {
  const {
    circuit,
    setCircuitName,
    setNumQubits,
    simulate,
    isSimulating,
    undo,
    redo,
    reset,
    past,
    future,
    importCircuit,
  } = useCircuitStore();

  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');

  const exportQASM = () => {
    const qasm = circuitToQASM(circuit);
    const blob = new Blob([qasm], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.name.replace(/\s+/g, '_')}.qasm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportQiskit = () => {
    const code = circuitToQiskit(circuit);
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.name.replace(/\s+/g, '_')}.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    try {
      const imported = qasmToCircuit(importText);
      importCircuit(imported);
      setShowImport(false);
      setImportText('');
    } catch (e) {
      alert('Failed to parse QASM: ' + (e as Error).message);
    }
  };

  const tabs: { key: RightPanel; label: string; icon: string }[] = [
    { key: 'properties', label: 'Props', icon: '⚙️' },
    { key: 'results', label: 'Results', icon: '📊' },
    { key: 'code', label: 'Code', icon: '💻' },
    { key: 'topology', label: 'Topo', icon: '🔗' },
    { key: 'optimizer', label: 'Opt', icon: '✨' },
    { key: 'noise', label: 'Noise', icon: '🔊' },
    { key: 'qml', label: 'QML', icon: '🧠' },
    { key: 'qec', label: 'QEC', icon: '🔒' },
    { key: 'vqe', label: 'VQE', icon: '⚛️' },
  ];

  return (
    <header className="h-14 border-b border-quantum-border bg-quantum-panel/80 backdrop-blur-sm flex items-center px-4 gap-3 shrink-0">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-quantum-cyan to-quantum-purple flex items-center justify-center shadow-glow-cyan">
          <span className="text-white text-xs font-bold">Q</span>
        </div>
        <input
          className="bg-transparent border-b border-transparent hover:border-quantum-border focus:border-quantum-cyan px-1 py-0.5 text-lg font-mono text-quantum-cyan text-glow-cyan w-48 outline-none transition-colors"
          value={circuit.name}
          onChange={(e) => setCircuitName(e.target.value)}
        />
      </div>

      <div className="h-8 w-px bg-quantum-border mx-2" />

      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-400">Qubits:</span>
        <input
          type="number"
          min={1}
          max={30}
          value={circuit.numQubits}
          onChange={(e) => setNumQubits(Math.max(1, Math.min(30, parseInt(e.target.value) || 1)))}
          className="input-field w-16 py-1 text-center"
        />
      </div>

      <div className="h-8 w-px bg-quantum-border mx-2" />

      <div className="flex items-center gap-1">
        <button onClick={undo} disabled={past.length === 0} className="btn-ghost disabled:opacity-30" title="Undo (Ctrl+Z)">
          ↶
        </button>
        <button onClick={redo} disabled={future.length === 0} className="btn-ghost disabled:opacity-30" title="Redo (Ctrl+Y)">
          ↷
        </button>
        <button onClick={reset} className="btn-ghost" title="Clear circuit">
          🗑️
        </button>
      </div>

      <div className="h-8 w-px bg-quantum-border mx-2" />

      <div className="flex items-center gap-1">
        <button onClick={() => setShowImport(true)} className="btn-secondary">
          Import QASM
        </button>
        <button onClick={exportQASM} className="btn-secondary">
          Export QASM
        </button>
        <button onClick={exportQiskit} className="btn-secondary">
          Export Qiskit
        </button>
      </div>

      <div className="h-8 w-px bg-quantum-border mx-2" />

      <div className="flex items-center gap-1 bg-quantum-bg/50 rounded-lg p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setRightPanel(t.key)}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
              rightPanel === t.key
                ? 'bg-quantum-cyan text-quantum-bg shadow-glow-cyan'
                : 'text-slate-400 hover:text-white hover:bg-quantum-border'
            }`}
          >
            <span className="mr-1">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1" />

      <button
        onClick={() => simulate(false)}
        disabled={isSimulating}
        className="btn-primary flex items-center gap-2 px-4 py-2"
      >
        {isSimulating ? (
          <>
            <span className="inline-block w-3 h-3 border-2 border-quantum-bg border-t-transparent rounded-full animate-spin" />
            Simulating...
          </>
        ) : (
          <>
            <span>▶</span>
            Simulate
          </>
        )}
      </button>

      {showImport && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImport(false)}>
          <div className="panel p-6 w-[600px]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-4">Import QASM Code</h3>
            <textarea
              className="input-field w-full h-64 font-mono text-xs resize-none"
              placeholder="Paste QASM code here..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowImport(false)} className="btn-secondary">Cancel</button>
              <button onClick={handleImport} className="btn-primary">Import</button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
