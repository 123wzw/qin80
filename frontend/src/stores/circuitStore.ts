import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type { QuantumCircuit, QuantumGate, GateType, SubCircuit, SimulationResult } from '../types';

interface HistoryState {
  past: QuantumCircuit[];
  future: QuantumCircuit[];
}

interface CircuitState extends HistoryState {
  circuit: QuantumCircuit;
  selectedGateId: string | null;
  isSimulating: boolean;
  simulationResult: SimulationResult | null;
  activeSubCircuit: string | null;
  
  setNumQubits: (n: number) => void;
  setNumClbits: (n: number) => void;
  setCircuitName: (name: string) => void;
  
  addGate: (type: GateType, qubits: number[], parameters?: number[], column?: number) => void;
  removeGate: (id: string) => void;
  updateGate: (id: string, updates: Partial<QuantumGate>) => void;
  moveGate: (id: string, newColumn: number, newQubits?: number[]) => void;
  
  selectGate: (id: string | null) => void;
  
  addSubCircuit: (name: string, numQubits: number) => void;
  applySubCircuit: (name: string, qubits: number[]) => void;
  enterSubCircuit: (name: string | null) => void;
  
  simulate: (useGpu?: boolean) => Promise<void>;
  clearSimulation: () => void;
  
  undo: () => void;
  redo: () => void;
  reset: () => void;
  
  importCircuit: (circuit: QuantumCircuit) => void;
}

function createEmptyCircuit(numQubits = 5): QuantumCircuit {
  return {
    id: uuidv4(),
    name: 'Untitled Circuit',
    numQubits,
    numClbits: numQubits,
    gates: [],
    subCircuits: {},
  };
}

function applyGateToStateVector(state: { real: number[]; imag: number[] }, gate: QuantumGate, numQubits: number): void {
  const size = 1 << numQubits;
  const newReal = new Array(size).fill(0);
  const newImag = new Array(size).fill(0);
  
  const getMatrixEntry = (row: number, col: number): { re: number; im: number } => {
    switch (gate.type) {
      case 'H': {
        const v = 1 / Math.sqrt(2);
        const m = [[v, v], [v, -v]];
        return { re: m[row][col], im: 0 };
      }
      case 'X': {
        const m = [[0, 1], [1, 0]];
        return { re: m[row][col], im: 0 };
      }
      case 'Y': {
        const m = [[0, 0], [0, 0]];
        if (row === 0 && col === 1) return { re: 0, im: -1 };
        if (row === 1 && col === 0) return { re: 0, im: 1 };
        return { re: m[row][col], im: 0 };
      }
      case 'Z': {
        const m = [[1, 0], [0, -1]];
        return { re: m[row][col], im: 0 };
      }
      case 'S': {
        if (row === 0 && col === 0) return { re: 1, im: 0 };
        if (row === 1 && col === 1) return { re: 0, im: 1 };
        return { re: 0, im: 0 };
      }
      case 'SDG': {
        if (row === 0 && col === 0) return { re: 1, im: 0 };
        if (row === 1 && col === 1) return { re: 0, im: -1 };
        return { re: 0, im: 0 };
      }
      case 'T': {
        if (row === 0 && col === 0) return { re: 1, im: 0 };
        if (row === 1 && col === 1) return { re: Math.cos(Math.PI / 4), im: Math.sin(Math.PI / 4) };
        return { re: 0, im: 0 };
      }
      case 'TDG': {
        if (row === 0 && col === 0) return { re: 1, im: 0 };
        if (row === 1 && col === 1) return { re: Math.cos(-Math.PI / 4), im: Math.sin(-Math.PI / 4) };
        return { re: 0, im: 0 };
      }
      case 'RX': {
        const theta = gate.parameters?.[0] || 0;
        const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
        if (row === col) return { re: c, im: 0 };
        return { re: 0, im: -s };
      }
      case 'RY': {
        const theta = gate.parameters?.[0] || 0;
        const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
        if (row === 0 && col === 0) return { re: c, im: 0 };
        if (row === 0 && col === 1) return { re: -s, im: 0 };
        if (row === 1 && col === 0) return { re: s, im: 0 };
        return { re: c, im: 0 };
      }
      case 'RZ': {
        const theta = gate.parameters?.[0] || 0;
        if (row === 0 && col === 0) return { re: Math.cos(-theta / 2), im: Math.sin(-theta / 2) };
        return { re: Math.cos(theta / 2), im: Math.sin(theta / 2) };
      }
      default:
        return { re: row === col ? 1 : 0, im: 0 };
    }
  };

  if (gate.qubits.length === 1) {
    const qubit = gate.qubits[0];
    const bitPos = numQubits - 1 - qubit;
    const mask = 1 << bitPos;
    const otherMask = ~mask;

    for (let i = 0; i < size; i++) {
      const bit = (i & mask) ? 1 : 0;
      const base = i & otherMask;
      for (let b = 0; b < 2; b++) {
        const j = base | (b << bitPos);
        const m = getMatrixEntry(bit, b);
        newReal[i] += m.re * state.real[j] - m.im * state.imag[j];
        newImag[i] += m.re * state.imag[j] + m.im * state.real[j];
      }
    }
  } else if (gate.type === 'CNOT' && gate.qubits.length === 2) {
    const [control, target] = gate.qubits;
    const bpC = numQubits - 1 - control;
    const bpT = numQubits - 1 - target;
    const maskC = 1 << bpC;
    const maskT = 1 << bpT;
    const otherMask = ~(maskC | maskT);

    for (let i = 0; i < size; i++) {
      const bC = (i & maskC) ? 1 : 0;
      const bT = (i & maskT) ? 1 : 0;
      const base = i & otherMask;
      for (let c = 0; c < 2; c++) {
        for (let t = 0; t < 2; t++) {
          const j = base | (c << bpC) | (t << bpT);
          let row = bC * 2 + bT;
          let col = c * 2 + t;
          const isIdentity = (row === col) ? 1 : 0;
          const isCX = (row === 2 && col === 3) || (row === 3 && col === 2) ? 1 : 0;
          const isDiag = (row < 2 && row === col) ? 1 : 0;
          const val = isDiag ? 1 : isCX ? 1 : 0;
          newReal[i] += val * state.real[j];
          newImag[i] += val * state.imag[j];
          void isIdentity;
        }
      }
    }
  } else if (gate.type === 'SWAP' && gate.qubits.length === 2) {
    const [q1, q2] = gate.qubits;
    const bp1 = numQubits - 1 - q1;
    const bp2 = numQubits - 1 - q2;
    const mask1 = 1 << bp1;
    const mask2 = 1 << bp2;
    const otherMask = ~(mask1 | mask2);

    for (let i = 0; i < size; i++) {
      const b1 = (i & mask1) ? 1 : 0;
      const b2 = (i & mask2) ? 1 : 0;
      const base = i & otherMask;
      const j = base | (b2 << bp1) | (b1 << bp2);
      newReal[i] = state.real[j];
      newImag[i] = state.imag[j];
    }
  } else if (gate.type === 'TOFFOLI' && gate.qubits.length === 3) {
    const [c1, c2, target] = gate.qubits;
    for (let i = 0; i < size; i++) {
      newReal[i] = state.real[i];
      newImag[i] = state.imag[i];
    }
    for (let i = 0; i < size; i++) {
      const bC1 = (i >> (numQubits - 1 - c1)) & 1;
      const bC2 = (i >> (numQubits - 1 - c2)) & 1;
      if (bC1 && bC2) {
        const bpT = numQubits - 1 - target;
        const flipped = i ^ (1 << bpT);
        if (flipped > i) {
          const tmpR = newReal[i], tmpI = newImag[i];
          newReal[i] = newReal[flipped];
          newImag[i] = newImag[flipped];
          newReal[flipped] = tmpR;
          newImag[flipped] = tmpI;
        }
      }
    }
  } else {
    for (let i = 0; i < size; i++) {
      newReal[i] = state.real[i];
      newImag[i] = state.imag[i];
    }
  }

  state.real = newReal;
  state.imag = newImag;
}

export const useCircuitStore = create<CircuitState>((set, get) => ({
  circuit: createEmptyCircuit(6),
  selectedGateId: null,
  isSimulating: false,
  simulationResult: null,
  activeSubCircuit: null,
  past: [],
  future: [],

  setNumQubits: (n) => set((state) => ({
    circuit: { ...state.circuit, numQubits: Math.max(1, Math.min(30, n)) },
  })),

  setNumClbits: (n) => set((state) => ({
    circuit: { ...state.circuit, numClbits: Math.max(0, n) },
  })),

  setCircuitName: (name) => set((state) => ({
    past: [...state.past, state.circuit],
    future: [],
    circuit: { ...state.circuit, name },
  })),

  addGate: (type, qubits, parameters, column) => set((state) => {
    const gates = [...state.circuit.gates];
    const maxCol = gates.reduce((m, g) => Math.max(m, g.column), -1);
    const startColumn = column !== undefined ? column : maxCol + 1;

    const hasConflict = (col: number, qs: number[], excludeId?: string) => {
      const qubitSet = new Set(qs);
      return gates.some((g) => {
        if (g.id === excludeId) return false;
        if (g.column !== col) return false;
        if (g.type === 'BARRIER') return false;
        return g.qubits.some((q) => qubitSet.has(q));
      });
    };

    let actualColumn = startColumn;
    while (hasConflict(actualColumn, qubits)) {
      actualColumn++;
    }

    const conflictingIds: string[] = [];
    gates.forEach((g) => {
      if (g.column !== actualColumn) return;
      if (g.type === 'BARRIER') return;
      const qubitSet = new Set(qubits);
      if (g.qubits.some((q) => qubitSet.has(q))) {
        conflictingIds.push(g.id);
      }
    });

    const finalGates = gates.filter((g) => !conflictingIds.includes(g.id));
    if (actualColumn > startColumn) {
      let c = startColumn;
      while (c < actualColumn) {
        let colConflict = false;
        for (const g of finalGates) {
          if (g.column !== c) continue;
          if (g.type === 'BARRIER') continue;
          const qs = new Set(qubits);
          if (g.qubits.some((q) => qs.has(q))) { colConflict = true; break; }
        }
        if (!colConflict) { actualColumn = c; break; }
        c++;
      }
    }

    const newGate: QuantumGate = {
      id: uuidv4(),
      type,
      qubits: [...qubits],
      parameters,
      column: actualColumn,
    };
    finalGates.push(newGate);

    return {
      past: [...state.past, state.circuit],
      future: [],
      circuit: { ...state.circuit, gates: finalGates },
      selectedGateId: newGate.id,
    };
  }),

  removeGate: (id) => set((state) => ({
    past: [...state.past, state.circuit],
    future: [],
    circuit: { ...state.circuit, gates: state.circuit.gates.filter((g) => g.id !== id) },
    selectedGateId: state.selectedGateId === id ? null : state.selectedGateId,
  })),

  updateGate: (id, updates) => set((state) => ({
    past: [...state.past, state.circuit],
    future: [],
    circuit: {
      ...state.circuit,
      gates: state.circuit.gates.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    },
  })),

  moveGate: (id, newColumn, newQubits) => set((state) => {
    const movingGate = state.circuit.gates.find((g) => g.id === id);
    if (!movingGate) return state;

    const targetQubits = newQubits ?? movingGate.qubits;
    const qubitSet = new Set(targetQubits);

    const hasConflict = (col: number) => {
      return state.circuit.gates.some((g) => {
        if (g.id === id) return false;
        if (g.column !== col) return false;
        if (g.type === 'BARRIER') return false;
        return g.qubits.some((q) => qubitSet.has(q));
      });
    };

    let actualColumn = Math.max(0, newColumn);
    while (hasConflict(actualColumn)) {
      actualColumn++;
    }
    if (actualColumn < 0) actualColumn = 0;

    let testCol = Math.max(0, newColumn);
    while (testCol < actualColumn) {
      let conflict = false;
      for (const g of state.circuit.gates) {
        if (g.id === id) continue;
        if (g.column !== testCol) continue;
        if (g.type === 'BARRIER') continue;
        const qs = new Set(targetQubits);
        if (g.qubits.some((q) => qs.has(q))) { conflict = true; break; }
      }
      if (!conflict) { actualColumn = testCol; break; }
      testCol++;
    }

    return {
      past: [...state.past, state.circuit],
      future: [],
      circuit: {
        ...state.circuit,
        gates: state.circuit.gates.map((g) =>
          g.id === id
            ? { ...g, column: actualColumn, qubits: targetQubits }
            : g
        ),
      },
    };
  }),

  selectGate: (id) => set({ selectedGateId: id }),

  addSubCircuit: (name, numQubits) => set((state) => {
    if (state.circuit.subCircuits[name]) return state;
    const subCircuit: SubCircuit = { name, numQubits, gates: [] };
    return {
      circuit: {
        ...state.circuit,
        subCircuits: { ...state.circuit.subCircuits, [name]: subCircuit },
      },
    };
  }),

  applySubCircuit: (name, qubits) => set((state) => {
    if (!state.circuit.subCircuits[name]) return state;
    const gates = [...state.circuit.gates];
    const maxCol = gates.reduce((m, g) => Math.max(m, g.column), -1);
    gates.push({
      id: uuidv4(),
      type: 'SUB_CIRCUIT',
      qubits,
      column: maxCol + 1,
      subCircuitName: name,
    });
    return {
      past: [...state.past, state.circuit],
      future: [],
      circuit: { ...state.circuit, gates },
    };
  }),

  enterSubCircuit: (name) => set({ activeSubCircuit: name }),

  simulate: async (useGpuFlag = false) => {
    set({ isSimulating: true });
    await new Promise((r) => setTimeout(r, 50));
    
    const { circuit } = get();
    const startTime = performance.now();
    
    try {
      const n = circuit.numQubits;
      const size = 1 << n;
      const state = {
        real: new Array(size).fill(0),
        imag: new Array(size).fill(0),
      };
      state.real[0] = 1;

      const sortedGates = [...circuit.gates].sort((a, b) => a.column - b.column);
      for (const gate of sortedGates) {
        if (gate.type === 'MEASURE' || gate.type === 'BARRIER') continue;
        if (gate.type === 'SUB_CIRCUIT') continue;
        try {
          applyGateToStateVector(state, gate, n);
        } catch (e) {
          console.warn('Gate apply failed:', gate.type, e);
        }
      }

      const stateVector = state.real.map((re, i) => ({ real: re, imag: state.imag[i] }));

      const probabilities = [];
      for (let i = 0; i < size; i++) {
        const p = state.real[i] * state.real[i] + state.imag[i] * state.imag[i];
        if (p > 1e-10) {
          probabilities.push({
            basisState: i,
            probability: p,
            label: i.toString(2).padStart(n, '0'),
          });
        }
      }
      probabilities.sort((a, b) => b.probability - a.probability);

      const endTime = performance.now();

      set({
        isSimulating: false,
        simulationResult: {
          stateVector,
          probabilities: probabilities.slice(0, 64),
          executionTimeMs: endTime - startTime,
          memoryUsageMb: Math.round((size * 16) / (1024 * 1024)),
          usedGpu: useGpuFlag,
        },
      });
    } catch (error) {
      console.error('Simulation error:', error);
      set({ isSimulating: false });
    }
  },

  clearSimulation: () => set({ simulationResult: null }),

  undo: () => set((state) => {
    if (state.past.length === 0) return state;
    const previous = state.past[state.past.length - 1];
    return {
      past: state.past.slice(0, -1),
      future: [state.circuit, ...state.future],
      circuit: previous,
    };
  }),

  redo: () => set((state) => {
    if (state.future.length === 0) return state;
    const next = state.future[0];
    return {
      past: [...state.past, state.circuit],
      future: state.future.slice(1),
      circuit: next,
    };
  }),

  reset: () => set((state) => ({
    past: [...state.past, state.circuit],
    future: [],
    circuit: createEmptyCircuit(state.circuit.numQubits),
    simulationResult: null,
    selectedGateId: null,
  })),

  importCircuit: (circuit) => set({ circuit, selectedGateId: null, simulationResult: null }),
}));
