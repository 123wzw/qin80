# Quantum Circuit Design & Simulation System

A comprehensive quantum circuit design platform similar to IBM Quantum Composer, supporting up to 30 qubits with GPU acceleration.

## Architecture

```
qin80/
├── quantum-simulator/      # C++ quantum state simulator (CUDA accelerated)
├── frontend/               # React + WebGL circuit designer
├── optimizer-service/      # Python ZX-calculus circuit optimization
├── noise-service/          # Julia noise simulation service
└── shared/                 # Shared data structures and interfaces
```

## Components

1. **C++ Quantum Simulator** - Core quantum state vector simulation with sparse matrices and CUDA GPU acceleration
2. **React Circuit Designer** - Drag-and-drop quantum circuit builder with WebGL rendering
3. **Python Optimizer** - ZX-calculus based circuit optimization service
4. **Julia Noise Simulator** - Realistic quantum noise simulation with fidelity reports

## Features

- Up to 30 qubit simulation
- Single qubit gates: H, X, Y, Z, S, T, Rx, Ry, Rz
- Multi qubit gates: CNOT, SWAP, Toffoli (CCX)
- Nested sub-circuits
- QASM and Qiskit import/export
- IBM Quantum device topology validation
- Noise simulation and fidelity analysis
- Circuit optimization via ZX-calculus
