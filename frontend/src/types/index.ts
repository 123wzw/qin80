export type GateType =
  | 'H' | 'X' | 'Y' | 'Z'
  | 'S' | 'T' | 'SDG' | 'TDG'
  | 'RX' | 'RY' | 'RZ' | 'U'
  | 'CNOT' | 'SWAP' | 'TOFFOLI'
  | 'SUB_CIRCUIT' | 'MEASURE' | 'BARRIER';

export interface QuantumGate {
  id: string;
  type: GateType;
  qubits: number[];
  parameters?: number[];
  column: number;
  subCircuitName?: string;
}

export interface SubCircuit {
  name: string;
  numQubits: number;
  gates: QuantumGate[];
}

export interface QuantumCircuit {
  id: string;
  name: string;
  numQubits: number;
  numClbits: number;
  gates: QuantumGate[];
  subCircuits: Record<string, SubCircuit>;
}

export interface ComplexNumber {
  real: number;
  imag: number;
}

export interface ProbabilityEntry {
  basisState: number;
  probability: number;
  label: string;
}

export interface SimulationResult {
  stateVector: ComplexNumber[];
  probabilities: ProbabilityEntry[];
  executionTimeMs: number;
  memoryUsageMb: number;
  usedGpu: boolean;
  shots?: Record<string, number>;
}

export interface DeviceTopology {
  name: string;
  numQubits: number;
  edges: [number, number][];
  qubitNames: string[];
  gateErrors: Record<string, number>;
  t1Times: Record<number, number>;
  t2Times: Record<number, number>;
}

export interface FidelityReport {
  averageFidelity: number;
  perQubitFidelity: number[];
  gateErrorRate: number;
  decoherenceError: number;
  noiseModel: string;
  totalShots: number;
  histogram?: Record<string, number>;
}

export interface GateInfo {
  type: GateType;
  label: string;
  symbol: string;
  numQubits: number;
  hasParams: boolean;
  paramNames?: string[];
  color: string;
  category: 'single' | 'multi' | 'measure' | 'other';
  description: string;
}

export const GATE_LIBRARY: GateInfo[] = [
  { type: 'H', label: 'H', symbol: 'H', numQubits: 1, hasParams: false, color: '#00d4ff', category: 'single', description: 'Hadamard gate - creates superposition' },
  { type: 'X', label: 'X', symbol: 'X', numQubits: 1, hasParams: false, color: '#ef4444', category: 'single', description: 'Pauli-X gate (NOT gate)' },
  { type: 'Y', label: 'Y', symbol: 'Y', numQubits: 1, hasParams: false, color: '#f59e0b', category: 'single', description: 'Pauli-Y gate' },
  { type: 'Z', label: 'Z', symbol: 'Z', numQubits: 1, hasParams: false, color: '#8b5cf6', category: 'single', description: 'Pauli-Z gate (phase flip)' },
  { type: 'S', label: 'S', symbol: 'S', numQubits: 1, hasParams: false, color: '#10b981', category: 'single', description: 'S gate (π/2 phase)' },
  { type: 'T', label: 'T', symbol: 'T', numQubits: 1, hasParams: false, color: '#10b981', category: 'single', description: 'T gate (π/4 phase)' },
  { type: 'SDG', label: 'S†', symbol: 'SDG', numQubits: 1, hasParams: false, color: '#6ee7b7', category: 'single', description: 'S-dagger gate (-π/2 phase)' },
  { type: 'TDG', label: 'T†', symbol: 'TDG', numQubits: 1, hasParams: false, color: '#6ee7b7', category: 'single', description: 'T-dagger gate (-π/4 phase)' },
  { type: 'RX', label: 'Rx', symbol: 'Rx', numQubits: 1, hasParams: true, paramNames: ['θ'], color: '#ec4899', category: 'single', description: 'Rotation around X-axis' },
  { type: 'RY', label: 'Ry', symbol: 'Ry', numQubits: 1, hasParams: true, paramNames: ['θ'], color: '#ec4899', category: 'single', description: 'Rotation around Y-axis' },
  { type: 'RZ', label: 'Rz', symbol: 'Rz', numQubits: 1, hasParams: true, paramNames: ['θ'], color: '#ec4899', category: 'single', description: 'Rotation around Z-axis' },
  { type: 'U', label: 'U', symbol: 'U', numQubits: 1, hasParams: true, paramNames: ['θ', 'φ', 'λ'], color: '#a855f7', category: 'single', description: 'Universal single-qubit gate' },
  { type: 'CNOT', label: 'CX', symbol: 'CX', numQubits: 2, hasParams: false, color: '#00d4ff', category: 'multi', description: 'Controlled-NOT gate' },
  { type: 'SWAP', label: 'SWAP', symbol: '×', numQubits: 2, hasParams: false, color: '#f59e0b', category: 'multi', description: 'Swap two qubits' },
  { type: 'TOFFOLI', label: 'CCX', symbol: 'CCX', numQubits: 3, hasParams: false, color: '#8b5cf6', category: 'multi', description: 'Toffoli gate (CCNOT)' },
  { type: 'MEASURE', label: 'M', symbol: '📊', numQubits: 1, hasParams: false, color: '#f59e0b', category: 'measure', description: 'Measure qubit to classical bit' },
  { type: 'BARRIER', label: '▮', symbol: '▮', numQubits: 0, hasParams: false, color: '#64748b', category: 'other', description: 'Barrier - prevents optimization across' },
];
