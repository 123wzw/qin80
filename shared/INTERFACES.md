# Shared Data Interfaces

This directory contains shared data structures and API specifications used across all services.

## Circuit Data Format

All services use a common JSON format for representing quantum circuits:

```json
{
  "id": "uuid-string",
  "name": "Circuit Name",
  "numQubits": 5,
  "numClbits": 5,
  "gates": [
    {
      "id": "gate-uuid",
      "type": "H",
      "qubits": [0],
      "parameters": null,
      "column": 0
    },
    {
      "id": "gate-uuid-2",
      "type": "CNOT",
      "qubits": [0, 1],
      "parameters": null,
      "column": 1
    },
    {
      "id": "gate-uuid-3",
      "type": "RX",
      "qubits": [2],
      "parameters": [1.57079632679],
      "column": 2
    }
  ],
  "subCircuits": {
    "my_subcircuit": {
      "name": "my_subcircuit",
      "numQubits": 2,
      "gates": []
    }
  }
}
```

## Gate Types

| Type | Qubits | Parameters | Description |
|------|--------|------------|-------------|
| H | 1 | - | Hadamard |
| X | 1 | - | Pauli-X |
|| Y | 1 | - | Pauli-Y |
| | Z | 1 | - | Pauli-Z |
| | S | 1 | - | S gate (π/2 phase) |
| | T | 1 | - | T gate (π/4 phase) |
| | SDG | 1 | - | S-dagger |
| | TDG | 1 | - | T-dagger |
| | RX | 1 | θ | Rotation X |
| | RY | 1 | θ | Rotation Y |
| | RZ | 1 | θ | Rotation Z |
| | U | 1 | θ, φ, λ | Universal single-qubit |
| | CNOT | 2 | - | Controlled-NOT |
| | SWAP | 2 | - | Swap |
| | TOFFOLI | 3 | - | Toffoli (CCX) |
| | MEASURE | 1 | clbit | Measurement |
| | BARRIER | N | - | Barrier |
| | SUB_CIRCUIT | N | - | Sub-circuit call |

## API Endpoints

### Optimizer Service (Port 8000)

```
GET  /           - Service info
GET  /health     - Health check
GET  /rules      - List optimization rules
POST /optimize   - Optimize circuit (ZX-calculus)
```

### Noise Service (Port 8080)

```
GET  /              - Service info
GET  /health        - Health check
GET  /noise-models  - List noise models
POST /simulate      - Run noisy simulation
```

## Device Topology Format

```json
{
  "name": "ibmq_5_yorktown",
  "numQubits": 5,
  "edges": [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4]],
  "qubitNames": ["Q0", "Q1", "Q2", "Q3", "Q4"],
  "gateErrors": { "cx": 0.01, "u3": 0.001, "measure": 0.02 },
  "t1Times": { "0": 72.8, "1": 68.2, ... },
  "t2Times": { "0": 58.3, "1": 52.1, ... }
}
```
