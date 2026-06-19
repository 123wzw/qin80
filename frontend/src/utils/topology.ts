import type { DeviceTopology, QuantumCircuit, QuantumGate } from '../types';

export const IBM_DEVICE_TOPOLOGIES: DeviceTopology[] = [
  {
    name: 'ibmq_5_yorktown (5 qubits)',
    numQubits: 5,
    edges: [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4]],
    qubitNames: ['Q0', 'Q1', 'Q2', 'Q3', 'Q4'],
    gateErrors: { cx: 0.01, u3: 0.001, measure: 0.02 },
    t1Times: { 0: 72.8, 1: 68.2, 2: 81.5, 3: 75.1, 4: 69.4 },
    t2Times: { 0: 58.3, 1: 52.1, 2: 65.7, 3: 60.2, 4: 55.8 },
  },
  {
    name: 'ibmq_16_melbourne (15 qubits)',
    numQubits: 15,
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6],
      [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12],
      [12, 13], [13, 14], [0, 14], [1, 13], [2, 12], [3, 11],
      [4, 10], [5, 9], [6, 8],
    ],
    qubitNames: Array.from({ length: 15 }, (_, i) => `Q${i}`),
    gateErrors: { cx: 0.015, u3: 0.002, measure: 0.025 },
    t1Times: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i, 60 + Math.random() * 40])),
    t2Times: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i, 40 + Math.random() * 30])),
  },
  {
    name: 'ibm_brisbane (127 qubits)',
    numQubits: 127,
    edges: generateHeavyHexEdges(127),
    qubitNames: Array.from({ length: 127 }, (_, i) => `Q${i}`),
    gateErrors: { cx: 0.008, u3: 0.0005, measure: 0.015 },
    t1Times: Object.fromEntries(Array.from({ length: 127 }, (_, i) => [i, 200 + Math.random() * 100])),
    t2Times: Object.fromEntries(Array.from({ length: 127 }, (_, i) => [i, 150 + Math.random() * 80])),
  },
  {
    name: 'Custom Linear (10 qubits)',
    numQubits: 10,
    edges: Array.from({ length: 9 }, (_, i) => [i, i + 1] as [number, number]),
    qubitNames: Array.from({ length: 10 }, (_, i) => `Q${i}`),
    gateErrors: { cx: 0.01, u3: 0.001, measure: 0.02 },
    t1Times: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 100])),
    t2Times: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 80])),
  },
  {
    name: 'Fully Connected (8 qubits)',
    numQubits: 8,
    edges: (() => {
      const e: [number, number][] = [];
      for (let i = 0; i < 8; i++) {
        for (let j = i + 1; j < 8; j++) e.push([i, j]);
      }
      return e;
    })(),
    qubitNames: Array.from({ length: 8 }, (_, i) => `Q${i}`),
    gateErrors: { cx: 0.005, u3: 0.0005, measure: 0.01 },
    t1Times: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, 200])),
    t2Times: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, 150])),
  },
];

function generateHeavyHexEdges(n: number): [number, number][] {
  const edges: [number, number][] = [];
  const perRow = Math.ceil(Math.sqrt(n * 2 / 3));
  let idx = 0;
  const rows = Math.ceil(n / perRow);
  
  for (let r = 0; r < rows && idx < n; r++) {
    for (let c = 0; c < perRow && idx < n; c++) {
      if (c > 0) edges.push([idx - 1, idx]);
      if (r > 0 && (r % 2 === 0 || c % 2 === 0) && idx - perRow >= 0) {
        edges.push([idx - perRow, idx]);
      }
      idx++;
    }
  }
  return edges.filter(([a, b]) => a < n && b < n);
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateCircuitAgainstTopology(
  circuit: QuantumCircuit,
  topology: DeviceTopology
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (circuit.numQubits > topology.numQubits) {
    errors.push(
      `Circuit uses ${circuit.numQubits} qubits but device "${topology.name}" only has ${topology.numQubits}`
    );
  }

  const edgeSet = new Set(
    topology.edges.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`)
  );

  circuit.gates.forEach((gate, idx) => {
    for (const q of gate.qubits) {
      if (q >= topology.numQubits) {
        errors.push(`Gate ${idx + 1} (${gate.type}): Qubit ${q} exceeds device range [0, ${topology.numQubits - 1}]`);
      }
    }

    if (gate.qubits.length >= 2 && gate.type !== 'BARRIER' && gate.type !== 'MEASURE') {
      for (let i = 0; i < gate.qubits.length; i++) {
        for (let j = i + 1; j < gate.qubits.length; j++) {
          const key = `${Math.min(gate.qubits[i], gate.qubits[j])}-${Math.max(gate.qubits[i], gate.qubits[j])}`;
          if (!edgeSet.has(key) && gate.qubits[i] < topology.numQubits && gate.qubits[j] < topology.numQubits) {
            warnings.push(
              `Gate ${idx + 1} (${gate.type}): Qubits ${gate.qubits[i]} and ${gate.qubits[j]} are not directly connected. SWAP gates may be needed.`
            );
          }
        }
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function estimateGateCount(circuit: QuantumCircuit): { single: number; multi: number; total: number; depth: number } {
  let single = 0;
  let multi = 0;
  const qubitDepths: number[] = Array(circuit.numQubits).fill(0);

  const sorted = [...circuit.gates].sort((a, b) => a.column - b.column);
  for (const gate of sorted) {
    if (gate.type === 'BARRIER') continue;
    if (gate.qubits.length <= 1) single++;
    else multi++;

    let maxD = 0;
    for (const q of gate.qubits) {
      if (q < qubitDepths.length) maxD = Math.max(maxD, qubitDepths[q]);
    }
    for (const q of gate.qubits) {
      if (q < qubitDepths.length) qubitDepths[q] = maxD + 1;
    }
  }

  return {
    single,
    multi,
    total: single + multi,
    depth: Math.max(...qubitDepths, 0),
  };
}
