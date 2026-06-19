import { useState } from 'react';
import { useCircuitStore } from '../stores/circuitStore';
import { circuitToQASM, circuitToQiskit, qasmToCircuit } from '../utils/qasm';

type ViewMode = 'qasm' | 'qiskit';

export default function CodePanel() {
  const { circuit, importCircuit } = useCircuitStore();
  const [mode, setMode] = useState<ViewMode>('qasm');
  const [editable, setEditable] = useState(false);
  const [editText, setEditText] = useState('');

  const code = mode === 'qasm' ? circuitToQASM(circuit) : circuitToQiskit(circuit);

  const handleApply = () => {
    try {
      if (mode === 'qasm') {
        const imported = qasmToCircuit(editText);
        importCircuit(imported);
        setEditable(false);
      }
    } catch (e) {
      alert('Parse error: ' + (e as Error).message);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(editable ? editText : code);
  };

  const handleDownload = () => {
    const text = editable ? editText : code;
    const ext = mode === 'qasm' ? 'qasm' : 'py';
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.name.replace(/\s+/g, '_')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-quantum-border flex items-center justify-between">
        <h2 className="text-sm font-semibold text-quantum-amber">
          💻 Code Export
        </h2>
        <div className="flex items-center gap-1 bg-quantum-bg/50 rounded-md p-0.5">
          <button
            onClick={() => setMode('qasm')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              mode === 'qasm' ? 'bg-quantum-amber text-quantum-bg' : 'text-slate-400 hover:text-white'
            }`}
          >
            QASM
          </button>
          <button
            onClick={() => setMode('qiskit')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              mode === 'qiskit' ? 'bg-quantum-amber text-quantum-bg' : 'text-slate-400 hover:text-white'
            }`}
          >
            Qiskit
          </button>
        </div>
      </div>

      <div className="px-4 py-2 border-b border-quantum-border flex items-center gap-2">
        {mode === 'qasm' && (
          <button
            onClick={() => {
              setEditText(code);
              setEditable(!editable);
            }}
            className="btn-secondary text-xs"
          >
            {editable ? 'Cancel Edit' : '✏️ Edit & Import'}
          </button>
        )}
        {editable && mode === 'qasm' && (
          <button onClick={handleApply} className="btn-primary text-xs">
            Apply Changes
          </button>
        )}
        <div className="flex-1" />
        <button onClick={handleCopy} className="btn-secondary text-xs">
          📋 Copy
        </button>
        <button onClick={handleDownload} className="btn-secondary text-xs">
          ⬇️ Download
        </button>
      </div>

      <div className="flex-1 overflow-auto bg-black/30">
        <pre className="p-4 text-xs font-mono leading-relaxed text-slate-300">
          {editable ? (
            <textarea
              className="w-full h-full bg-transparent border-none outline-none resize-none text-slate-300 font-mono text-xs"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              spellCheck={false}
            />
          ) : (
            <code>{highlightCode(code, mode)}</code>
          )}
        </pre>
      </div>
    </div>
  );
}

function highlightCode(code: string, mode: ViewMode) {
  const lines = code.split('\n');
  return lines.map((line, i) => {
    let highlighted = line;

    if (mode === 'qasm') {
      highlighted = highlighted
        .replace(/^(OPENQASM|include|qreg|creg|measure|barrier)\b/g, '<span class="text-quantum-purple">$1</span>')
        .replace(/\b(h|x|y|z|s|t|sdg|tdg|rx|ry|rz|u|cx|cnot|swap|ccx|toffoli)\b/g, '<span class="text-quantum-cyan">$1</span>')
        .replace(/\b(q|c)\[(\d+)\]/g, '<span class="text-quantum-green">$1</span>[<span class="text-quantum-amber">$2</span>]')
        .replace(/(\d+\.?\d*)/g, '<span class="text-quantum-pink">$1</span>');
    } else {
      highlighted = highlighted
        .replace(/^(from|import)\b/g, '<span class="text-quantum-purple">$1</span>')
        .replace(/\b(QuantumCircuit|measure|barrier|h|x|y|z|s|t|sdg|tdg|rx|ry|rz|cx|swap|ccx)\b/g, '<span class="text-quantum-cyan">$1</span>')
        .replace(/\b(qc)\b/g, '<span class="text-quantum-green">$1</span>')
        .replace(/(\d+\.?\d*)/g, '<span class="text-quantum-pink">$1</span>');
    }

    return (
      <div key={i}>
        <span className="inline-block w-8 text-right text-slate-600 select-none mr-4">{i + 1}</span>
        <span dangerouslySetInnerHTML={{ __html: highlighted }} />
      </div>
    );
  });
}
