import type { QuantumCircuit, QuantumGate, GateType } from '../types';
import { v4 as uuidv4 } from 'uuid';

export function circuitToQASM(circuit: QuantumCircuit): string {
  const lines: string[] = [];
  lines.push('OPENQASM 2.0;');
  lines.push('include "qelib1.inc";');
  lines.push('');
  lines.push(`qreg q[${circuit.numQubits}];`);
  if (circuit.numClbits > 0) {
    lines.push(`creg c[${circuit.numClbits}];`);
  }
  lines.push('');

  const sorted = [...circuit.gates].sort((a, b) => a.column - b.column);

  for (const gate of sorted) {
    lines.push(gateToQASM(gate));
  }

  return lines.join('\n');
}

function gateToQASM(gate: QuantumGate): string {
  if (gate.type === 'MEASURE') {
    const clbit = gate.parameters?.[0] ?? gate.qubits[0];
    return `measure q[${gate.qubits[0]}] -> c[${clbit}];`;
  }
  if (gate.type === 'BARRIER') {
    const qubits = gate.qubits.length > 0
      ? gate.qubits.map((q) => `q[${q}]`).join(', ')
      : Array.from({ length: 5 }, (_, i) => `q[${i}]`).join(', ');
    return `barrier ${qubits};`;
  }
  if (gate.type === 'SUB_CIRCUIT') {
    return `// subcircuit: ${gate.subCircuitName} on qubits ${gate.qubits.join(', ')}`;
  }
  if (gate.type === 'TOFFOLI') {
    return `ccx q[${gate.qubits[0]}], q[${gate.qubits[1]}], q[${gate.qubits[2]}];`;
  }
  if (gate.type === 'CNOT') {
    return `cx q[${gate.qubits[0]}], q[${gate.qubits[1]}];`;
  }
  if (gate.type === 'SWAP') {
    return `swap q[${gate.qubits[0]}], q[${gate.qubits[1]}];`;
  }

  const name = gate.type.toLowerCase();
  const params = gate.parameters && gate.parameters.length > 0
    ? `(${gate.parameters.map((p) => Number(p.toFixed(6))).join(', ')})`
    : '';
  const qubits = gate.qubits.map((q) => `q[${q}]`).join(', ');

  return `${name}${params} ${qubits};`;
}

export function circuitToQiskit(circuit: QuantumCircuit): string {
  const lines: string[] = [];
  lines.push('from qiskit import QuantumCircuit');
  lines.push('');
  lines.push(`qc = QuantumCircuit(${circuit.numQubits}${circuit.numClbits > 0 ? `, ${circuit.numClbits}` : ''})`);
  lines.push('');

  const sorted = [...circuit.gates].sort((a, b) => a.column - b.column);

  for (const gate of sorted) {
    lines.push(gateToQiskit(gate));
  }

  return lines.join('\n');
}

function gateToQiskit(gate: QuantumGate): string {
  if (gate.type === 'MEASURE') {
    const clbit = gate.parameters?.[0] ?? gate.qubits[0];
    return `qc.measure(${gate.qubits[0]}, ${clbit})`;
  }
  if (gate.type === 'BARRIER') {
    const qubits = gate.qubits.length > 0 ? gate.qubits.join(', ') : '';
    return `qc.barrier(${qubits})`;
  }
  if (gate.type === 'SUB_CIRCUIT') {
    return `# subcircuit: ${gate.subCircuitName}`;
  }
  if (gate.type === 'TOFFOLI') {
    return `qc.ccx(${gate.qubits[0]}, ${gate.qubits[1]}, ${gate.qubits[2]})`;
  }
  if (gate.type === 'CNOT') {
    return `qc.cx(${gate.qubits[0]}, ${gate.qubits[1]})`;
  }

  const name = gate.type.toLowerCase();
  const args: string[] = [];
  if (gate.parameters && gate.parameters.length > 0) {
    args.push(...gate.parameters.map((p) => Number(p.toFixed(6)).toString()));
  }
  args.push(...gate.qubits.map((q) => q.toString()));

  return `qc.${name}(${args.join(', ')})`;
}

export function qasmToCircuit(qasm: string): QuantumCircuit {
  const lines = qasm.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//') && !l.startsWith('OPENQASM') && !l.startsWith('include'));

  let numQubits = 0;
  let numClbits = 0;
  const qregOffsets: Record<string, number> = {};
  const cregOffsets: Record<string, number> = {};
  const gates: QuantumGate[] = [];
  let column = 0;

  const gateNameMap: Record<string, GateType> = {
    h: 'H', x: 'X', y: 'Y', z: 'Z',
    s: 'S', t: 'T', sdg: 'SDG', tdg: 'TDG',
    rx: 'RX', ry: 'RY', rz: 'RZ', u: 'U',
    cx: 'CNOT', cnot: 'CNOT',
    swap: 'SWAP', ccx: 'TOFFOLI', toffoli: 'TOFFOLI',
  };

  for (const line of lines) {
    const cleanLine = line.replace(/;$/, '').trim();

    if (cleanLine.startsWith('qreg')) {
      const match = cleanLine.match(/qreg\s+(\w+)\s*\[\s*(\d+)\s*\]/);
      if (match) {
        const [, name, size] = match;
        qregOffsets[name] = numQubits;
        numQubits += parseInt(size);
      }
      continue;
    }

    if (cleanLine.startsWith('creg')) {
      const match = cleanLine.match(/creg\s+(\w+)\s*\[\s*(\d+)\s*\]/);
      if (match) {
        const [, name, size] = match;
        cregOffsets[name] = numClbits;
        numClbits += parseInt(size);
      }
      continue;
    }

    if (cleanLine.startsWith('measure')) {
      const match = cleanLine.match(/measure\s+(\w+)\s*\[\s*(\d+)\s*\]\s*->\s*(\w+)\s*\[\s*(\d+)\s*\]/);
      if (match) {
        const [, qreg, qidx, creg, cidx] = match;
        gates.push({
          id: uuidv4(),
          type: 'MEASURE',
          qubits: [(qregOffsets[qreg] || 0) + parseInt(qidx)],
          parameters: [(cregOffsets[creg] || 0) + parseInt(cidx)],
          column: column++,
        });
      }
      continue;
    }

    if (cleanLine.startsWith('barrier')) {
      const qubitMatches = [...cleanLine.matchAll(/(\w+)\s*\[\s*(\d+)\s*\]/g)];
      const qubits = qubitMatches.map((m) => (qregOffsets[m[1]] || 0) + parseInt(m[2]));
      if (qubits.length > 0) {
        gates.push({
          id: uuidv4(),
          type: 'BARRIER',
          qubits,
          column: column++,
        });
      }
      continue;
    }

    const paramMatch = cleanLine.match(/(\w+)\s*\(([^)]+)\)\s*(.*)/);
    let gateName: string;
    let params: number[] = [];
    let rest: string;

    if (paramMatch) {
      [, gateName, , rest] = paramMatch;
      const paramStr = paramMatch[2];
      params = paramStr.split(',').map((p) => {
        const trimmed = p.trim();
        if (trimmed.includes('pi') || trimmed.includes('π')) {
          return parseFloat(trimmed.replace(/pi|π/gi, Math.PI.toString()));
        }
        return parseFloat(trimmed);
      }).filter((n) => !isNaN(n));
    } else {
      const parts = cleanLine.split(/\s+/);
      gateName = parts[0];
      rest = parts.slice(1).join(' ');
    }

    const qubitMatches = [...rest.matchAll(/(\w+)\s*\[\s*(\d+)\s*\]/g)];
    const qubits = qubitMatches.map((m) => (qregOffsets[m[1]] || 0) + parseInt(m[2]));

    if (gateNameMap[gateName] && qubits.length > 0) {
      gates.push({
        id: uuidv4(),
        type: gateNameMap[gateName],
        qubits,
        parameters: params.length > 0 ? params : undefined,
        column: column++,
      });
    }
  }

  return {
    id: uuidv4(),
    name: 'Imported Circuit',
    numQubits: Math.max(5, numQubits),
    numClbits,
    gates,
    subCircuits: {},
  };
}
