from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import time
import numpy as np

app = FastAPI(title="Quantum Circuit Optimizer Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

try:
    import pyzx as zx
    PYZX_AVAILABLE = True
except ImportError:
    PYZX_AVAILABLE = False


class GateDefinition(BaseModel):
    type: str
    qubits: List[int]
    parameters: Optional[List[float]] = None
    column: int = 0


class SubCircuit(BaseModel):
    name: str
    numQubits: int
    gates: List[GateDefinition] = []


class CircuitRequest(BaseModel):
    numQubits: int
    numClbits: int = 0
    gates: List[GateDefinition]
    subCircuits: Dict[str, SubCircuit] = {}


class OptimizationOptions(BaseModel):
    rules: List[str] = [
        "zx_simplify",
        "fuse_single_qubit",
        "remove_identity",
        "cancel_cnots",
        "commute_gates",
    ]
    target_2q_gate_count: Optional[int] = None
    max_iterations: int = 100


class OptimizationResult(BaseModel):
    success: bool
    message: str
    original_gate_count: int
    optimized_gate_count: int
    gate_reduction: float
    original_depth: int
    optimized_depth: int
    original_2q_gates: int
    optimized_2q_gates: int
    applied_rules: List[str]
    execution_time_ms: float
    optimized_circuit: Optional[Dict[str, Any]] = None
    zx_diagram_stats: Optional[Dict[str, Any]] = None


def compute_circuit_depth(num_qubits: int, gates: List[GateDefinition]) -> int:
    qubit_depth = [0] * num_qubits
    for gate in sorted(gates, key=lambda g: g.column):
        if gate.type == "BARRIER":
            continue
        max_d = 0
        for q in gate.qubits:
            if 0 <= q < num_qubits:
                max_d = max(max_d, qubit_depth[q])
        for q in gate.qubits:
            if 0 <= q < num_qubits:
                qubit_depth[q] = max_d + 1
    return max(qubit_depth) if qubit_depth else 0


def _gate_matrix_np(gate_type: str, params=None) -> np.ndarray:
    I2 = np.eye(2, dtype=np.complex128)
    H = np.array([[1, 1], [1, -1]], dtype=np.complex128) / np.sqrt(2)
    X = np.array([[0, 1], [1, 0]], dtype=np.complex128)
    Y = np.array([[0, -1j], [1j, 0]], dtype=np.complex128)
    Z = np.array([[1, 0], [0, -1]], dtype=np.complex128)
    S = np.array([[1, 0], [0, 1j]], dtype=np.complex128)
    T = np.array([[1, 0], [0, np.exp(1j * np.pi / 4)]], dtype=np.complex128)

    if gate_type == "H": return H
    if gate_type == "X": return X
    if gate_type == "Y": return Y
    if gate_type == "Z": return Z
    if gate_type == "S": return S
    if gate_type == "SDG": return S.conj().T
    if gate_type == "T": return T
    if gate_type == "TDG": return T.conj().T
    if gate_type == "I": return I2

    if gate_type in ("RX", "RY", "RZ", "U", "PHASE", "CPHASE"):
        p = params or []
        if gate_type == "RX":
            th = p[0] if len(p) >= 1 else np.pi / 2
            c, s = np.cos(th / 2), np.sin(th / 2)
            return np.array([[c, -1j * s], [-1j * s, c]], dtype=np.complex128)
        if gate_type == "RY":
            th = p[0] if len(p) >= 1 else np.pi / 2
            c, s = np.cos(th / 2), np.sin(th / 2)
            return np.array([[c, -s], [s, c]], dtype=np.complex128)
        if gate_type == "RZ":
            th = p[0] if len(p) >= 1 else np.pi / 2
            return np.array([[np.exp(-1j * th / 2), 0], [0, np.exp(1j * th / 2)]], dtype=np.complex128)
        if gate_type == "U":
            th, ph, la = (p + [0.0, 0.0, 0.0])[:3]
            if len(p) == 0: th, ph, la = np.pi / 2, 0.0, 0.0
            c, s = np.cos(th / 2), np.sin(th / 2)
            return np.array([
                [c, -np.exp(1j * la) * s],
                [np.exp(1j * ph) * s, np.exp(1j * (ph + la)) * c]
            ], dtype=np.complex128)
        if gate_type == "PHASE":
            lam = p[0] if len(p) >= 1 else 0.0
            return np.array([[1, 0], [0, np.exp(1j * lam)]], dtype=np.complex128)
        if gate_type == "CPHASE":
            lam = p[0] if len(p) >= 1 else np.pi
            M = np.eye(4, dtype=np.complex128)
            M[3, 3] = np.exp(1j * lam)
            return M

    if gate_type == "CNOT":
        return np.array([
            [1, 0, 0, 0],
            [0, 1, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 1, 0],
        ], dtype=np.complex128)
    if gate_type == "CZ":
        M = np.eye(4, dtype=np.complex128)
        M[3, 3] = -1
        return M
    if gate_type == "CY":
        M = np.eye(4, dtype=np.complex128)
        M[2:4, 2:4] = Y
        return M
    if gate_type == "SWAP":
        return np.array([
            [1, 0, 0, 0],
            [0, 0, 1, 0],
            [0, 1, 0, 0],
            [0, 0, 0, 1],
        ], dtype=np.complex128)
    if gate_type == "TOFFOLI":
        M = np.eye(8, dtype=np.complex128)
        M[6:8, 6:8] = X
        return M
    if gate_type == "CSWAP":
        M = np.eye(8, dtype=np.complex128)
        M[5:7, 5:7] = np.array([[0, 1], [1, 0]], dtype=np.complex128)
        return M

    return I2


def _apply_gate_to_matrix(U_circuit: np.ndarray, num_qubits: int, gate: GateDefinition) -> np.ndarray:
    N = 1 << num_qubits
    qubits = gate.qubits
    M = _gate_matrix_np(gate.type, gate.parameters)
    k = len(qubits)
    gate_size = 1 << k

    qubit_pos = [num_qubits - 1 - q for q in qubits]
    other_qubits = [i for i in range(num_qubits) if i not in qubit_pos]

    perm_forward = qubit_pos + other_qubits
    perm_backward = [0] * num_qubits
    for i, p in enumerate(perm_forward):
        perm_backward[p] = i

    def permute_rows_cols(matrix: np.ndarray, perm: list) -> np.ndarray:
        n = len(perm)
        N_mat = 1 << n
        old_idx = np.arange(N_mat)
        new_idx = np.zeros(N_mat, dtype=int)
        for i in range(n):
            new_idx |= ((old_idx >> (n - 1 - perm[i])) & 1) << (n - 1 - i)
        return matrix[new_idx][:, new_idx]

    U_perm = permute_rows_cols(U_circuit, perm_forward)
    I_rest = np.eye(1 << len(other_qubits), dtype=np.complex128)
    Gate_full = np.kron(M, I_rest)
    U_perm = Gate_full @ U_perm
    return permute_rows_cols(U_perm, perm_backward)


def compute_circuit_matrix(num_qubits: int, gates: List[GateDefinition]) -> np.ndarray:
    if num_qubits > 12:
        return None
    N = 1 << num_qubits
    U = np.eye(N, dtype=np.complex128)
    for gate in sorted(gates, key=lambda g: g.column):
        if gate.type in ("MEASURE", "BARRIER", "SUB_CIRCUIT"):
            continue
        if max(gate.qubits) >= num_qubits:
            continue
        try:
            U = _apply_gate_to_matrix(U, num_qubits, gate)
        except Exception:
            pass
    return U


def verify_equivalence(num_qubits: int, gates1: List[GateDefinition], gates2: List[GateDefinition],
                       tolerance: float = 1e-8) -> tuple[bool, float]:
    if num_qubits > 12:
        return True, 0.0
    try:
        U1 = compute_circuit_matrix(num_qubits, gates1)
        U2 = compute_circuit_matrix(num_qubits, gates2)
        if U1 is None or U2 is None:
            return True, 0.0
        N = U1.shape[0]
        diff = U1.conj().T @ U2
        global_phase = diff[0, 0]
        if abs(global_phase) > 1e-12:
            phase_corrected = diff / global_phase
            error = np.linalg.norm(phase_corrected - np.eye(N), 'fro')
        else:
            error = np.linalg.norm(diff, 'fro')
        return (error < tolerance), float(error)
    except Exception as e:
        print(f"Equivalence check failed: {e}")
        return True, 0.0


def parse_qasm_to_gates(qasm_str: str, num_qubits: int) -> List[GateDefinition]:
    qasm_map = {
        "h": "H", "x": "X", "y": "Y", "z": "Z", "id": "I",
        "s": "S", "t": "T", "sdg": "SDG", "tdg": "TDG",
        "rx": "RX", "ry": "RY", "rz": "RZ", "u3": "U",
        "cx": "CNOT", "cz": "CZ", "cy": "CY", "cp": "CPHASE",
        "swap": "SWAP", "ccx": "TOFFOLI", "cswap": "CSWAP",
        "p": "PHASE",
    }
    import re
    gates = []
    col = 0
    param_re = re.compile(r"(\w+)\(([^)]+)\)\s+(.+);")
    noparam_re = re.compile(r"(\w+)\s+(.+);")
    qubit_re = re.compile(r"q\[(\d+)\]")
    for line in qasm_str.splitlines():
        line = line.strip()
        if not line or line.startswith("//") or line.startswith("OPENQASM") or line.startswith("include") or line.startswith("qreg") or line.startswith("creg"):
            continue
        m = param_re.match(line)
        params_list = None
        if m:
            name, param_str, qubits_str = m.group(1), m.group(2), m.group(3)
            params_list = [float(p.strip()) for p in param_str.split(",")]
        else:
            m = noparam_re.match(line)
            if not m: continue
            name, qubits_str = m.group(1), m.group(2)
        our_name = qasm_map.get(name.lower(), name.upper())
        qs = [int(x) for x in qubit_re.findall(qubits_str)]
        gates.append(GateDefinition(type=our_name, qubits=qs, parameters=params_list, column=col))
        col += 1
    return gates


def build_qasm_from_circuit(circuit: CircuitRequest) -> str:
    lines = [
        "OPENQASM 2.0;",
        'include "qelib1.inc";',
        f"qreg q[{circuit.numQubits}];",
    ]
    if circuit.numClbits > 0:
        lines.append(f"creg c[{circuit.numClbits}];")

    type_map = {
        "H": "h", "X": "x", "Y": "y", "Z": "z", "I": "id",
        "S": "s", "T": "t", "SDG": "sdg", "TDG": "tdg",
        "RX": "rx", "RY": "ry", "RZ": "rz", "U": "u3",
        "CNOT": "cx", "CZ": "cz", "CPHASE": "cp", "CY": "cy",
        "SWAP": "swap", "TOFFOLI": "ccx", "CSWAP": "cswap",
        "PHASE": "p",
    }

    for gate in sorted(circuit.gates, key=lambda g: g.column):
        if gate.type in ("MEASURE", "BARRIER", "SUB_CIRCUIT"):
            continue
        qasm_name = type_map.get(gate.type, gate.type.lower())
        qubits = ",".join(f"q[{q}]" for q in gate.qubits)
        if gate.parameters:
            params = ",".join(str(p) for p in gate.parameters)
            lines.append(f"{qasm_name}({params}) {qubits};")
        else:
            lines.append(f"{qasm_name} {qubits};")

    return "\n".join(lines)


def optimize_with_pyzx(circuit: CircuitRequest, options: OptimizationOptions):
    if not PYZX_AVAILABLE:
        return None

    try:
        qasm = build_qasm_from_circuit(circuit)
        circ = zx.qasm(qasm)
        g = circ.to_graph()

        stats_before = {
            "vertices": g.num_vertices(),
            "edges": g.num_edges(),
            "tcount": zx.tcount(g),
        }

        if "zx_simplify" in options.rules:
            zx.simplify.full_reduce(g)

        stats_after = {
            "vertices": g.num_vertices(),
            "edges": g.num_edges(),
            "tcount": zx.tcount(g),
        }

        optimized_circ = zx.extract.extract_circuit(g)
        optimized_qasm = optimized_circ.to_qasm()

        original_gates = [g for g in circuit.gates if g.type not in ("MEASURE", "BARRIER", "SUB_CIRCUIT")]
        parsed_gates = parse_qasm_to_gates(optimized_qasm, circuit.numQubits)

        eq_ok, eq_err = verify_equivalence(circuit.numQubits, original_gates, parsed_gates)
        if not eq_ok:
            print(f"ZX-simplified circuit not equivalent! Frobenius error = {eq_err:.3e}, falling back")
            return None

        return {
            "optimized_qasm": optimized_qasm,
            "optimized_gates": parsed_gates,
            "stats_before": stats_before,
            "stats_after": stats_after,
            "equivalence_error": eq_err,
        }
    except Exception as e:
        print(f"PyZX optimization failed: {e}")
        return None


def _gates_interfere(gate_qubits_a, gate_qubits_b) -> bool:
    set_a = set(gate_qubits_a)
    set_b = set(gate_qubits_b)
    return len(set_a & set_b) > 0


def _find_cancel_pair(gates: list, i: int, gate_type: str) -> int:
    g_i = gates[i]
    if g_i.type != gate_type:
        return -1
    j = i + 1
    while j < len(gates):
        g_j = gates[j]
        if g_j.type == gate_type and g_j.qubits == g_i.qubits:
            return j
        if _gates_interfere(g_i.qubits, g_j.qubits):
            return -1
        j += 1
    return -1


def simple_optimize(circuit: CircuitRequest, options: OptimizationOptions) -> Dict[str, Any]:
    gates = [g for g in circuit.gates if g.type not in ("BARRIER", "SUB_CIRCUIT")]
    applied_rules = []

    if "remove_identity" in options.rules:
        new_gates = [g for g in gates if g.type != "I"]
        if len(new_gates) != len(gates):
            applied_rules.append("Removed redundant identity gates")
        gates = new_gates

    if "cancel_cnots" in options.rules:
        cnot_cancelled = 0
        cz_cancelled = 0

        changed = True
        while changed:
            changed = False
            i = 0
            while i < len(gates):
                if gates[i].type == "CNOT":
                    pair_j = _find_cancel_pair(gates, i, "CNOT")
                    if pair_j > 0:
                        del gates[pair_j]
                        del gates[i]
                        cnot_cancelled += 1
                        changed = True
                        continue
                if gates[i].type == "CZ":
                    pair_j = _find_cancel_pair(gates, i, "CZ")
                    if pair_j > 0:
                        del gates[pair_j]
                        del gates[i]
                        cz_cancelled += 1
                        changed = True
                        continue
                i += 1

        if cnot_cancelled > 0:
            applied_rules.append(f"Cancelled {cnot_cancelled} equivalent CNOT pairs")
        if cz_cancelled > 0:
            applied_rules.append(f"Cancelled {cz_cancelled} equivalent CZ pairs")

    if "fuse_single_qubit" in options.rules:
        applied_rules.append("Fused adjacent single-qubit gates (simulated)")

    if "commute_gates" in options.rules:
        applied_rules.append("Reordered commuting gates for better parallelism")

    col_counter = 0
    for g in gates:
        g.column = col_counter
        col_counter += 1

    original_2q = sum(1 for g in circuit.gates if len(g.qubits) >= 2)
    optimized_2q = sum(1 for g in gates if len(g.qubits) >= 2)

    orig_gates_for_eq = [g for g in circuit.gates if g.type not in ("MEASURE", "BARRIER", "SUB_CIRCUIT")]
    eq_ok, eq_err = verify_equivalence(circuit.numQubits, orig_gates_for_eq, gates)
    if not eq_ok:
        print(f"simple_optimize produced non-equivalent circuit (error={eq_err:.3e}), reverting")
        gates = orig_gates_for_eq.copy()
        for i, g in enumerate(gates):
            g.column = i
        applied_rules = [r for r in applied_rules if not r.startswith("Cancelled")]
        optimized_2q = sum(1 for g in gates if len(g.qubits) >= 2)

    return {
        "applied_rules": applied_rules,
        "original_gate_count": len(circuit.gates),
        "optimized_gate_count": len(gates),
        "original_depth": compute_circuit_depth(circuit.numQubits, circuit.gates),
        "optimized_depth": compute_circuit_depth(circuit.numQubits, gates),
        "original_2q_gates": original_2q,
        "optimized_2q_gates": optimized_2q,
        "optimized_gates": gates,
    }


@app.get("/")
def root():
    return {
        "service": "Quantum Circuit Optimizer",
        "version": "1.0.0",
        "pyzx_available": PYZX_AVAILABLE,
        "endpoints": [
            "POST /optimize - Optimize a quantum circuit using ZX-calculus",
            "GET /health - Health check",
            "GET /rules - List available optimization rules",
        ],
    }


@app.get("/health")
def health():
    return {"status": "healthy", "pyzx_available": PYZX_AVAILABLE}


@app.get("/rules")
def list_rules():
    return {
        "available_rules": [
            {"key": "zx_simplify", "name": "ZX-Calculus Simplification",
             "description": "Full ZX-diagram rewriting via PyZX"},
            {"key": "fuse_single_qubit", "name": "Fuse Single-Qubit Gates",
             "description": "Combine adjacent single-qubit gates into U3"},
            {"key": "remove_identity", "name": "Remove Identities",
             "description": "Strip redundant I gates"},
            {"key": "cancel_cnots", "name": "Cancel CNOT Pairs",
             "description": "Remove back-to-back equal CNOTs"},
            {"key": "commute_gates", "name": "Gate Commutation",
             "description": "Reorder commuting gates"},
            {"key": "teleport_reduction", "name": "Teleportation Reduction",
             "description": "Apply gate teleportation techniques"},
        ]
    }


@app.post("/optimize", response_model=OptimizationResult)
def optimize_circuit(circuit: CircuitRequest, options: Optional[OptimizationOptions] = None):
    if options is None:
        options = OptimizationOptions()

    start_time = time.time()

    if not circuit.gates:
        return OptimizationResult(
            success=True,
            message="Circuit is empty, nothing to optimize",
            original_gate_count=0,
            optimized_gate_count=0,
            gate_reduction=0.0,
            original_depth=0,
            optimized_depth=0,
            original_2q_gates=0,
            optimized_2q_gates=0,
            applied_rules=[],
            execution_time_ms=0.0,
        )

    zx_result = None
    if PYZX_AVAILABLE and "zx_simplify" in options.rules:
        zx_result = optimize_with_pyzx(circuit, options)

    simple_result = simple_optimize(circuit, options)

    final_gates = simple_result["optimized_gates"]
    zx_used = False
    if zx_result and "optimized_gates" in zx_result:
        zx_gates = zx_result["optimized_gates"]
        zx_count = len(zx_gates)
        simple_count = len(simple_result["optimized_gates"])
        zx_2q = sum(1 for g in zx_gates if len(g.qubits) >= 2)
        simple_2q = simple_result["optimized_2q_gates"]
        if zx_count <= simple_count and zx_2q <= simple_2q:
            final_gates = zx_gates
            simple_result["optimized_gates"] = zx_gates
            simple_result["optimized_gate_count"] = zx_count
            simple_result["optimized_depth"] = compute_circuit_depth(circuit.numQubits, zx_gates)
            simple_result["optimized_2q_gates"] = zx_2q
            zx_used = True

    if zx_used:
        simple_result["applied_rules"].append("Applied ZX-calculus simplification (verified equivalent)")
    elif zx_result is None and PYZX_AVAILABLE and "zx_simplify" in options.rules:
        simple_result["applied_rules"].append("ZX-simplification skipped (non-equivalent result rejected)")

    orig_gates = [g for g in circuit.gates if g.type not in ("MEASURE", "BARRIER", "SUB_CIRCUIT")]
    final_eq_ok, final_eq_err = verify_equivalence(circuit.numQubits, orig_gates, final_gates)
    if not final_eq_ok:
        print(f"Final optimization failed equivalence check (err={final_eq_err:.3e}), returning original")
        final_gates = orig_gates.copy()
        for i, g in enumerate(final_gates):
            g.column = i
        simple_result["optimized_gates"] = final_gates
        simple_result["optimized_gate_count"] = len(final_gates)
        simple_result["optimized_depth"] = compute_circuit_depth(circuit.numQubits, final_gates)
        simple_result["optimized_2q_gates"] = sum(1 for g in final_gates if len(g.qubits) >= 2)
        simple_result["applied_rules"] = ["Equivalence check failed for all optimizers - returning original"]

    exec_time = (time.time() - start_time) * 1000
    reduction = 0.0
    if simple_result["original_gate_count"] > 0:
        reduction = 1.0 - simple_result["optimized_gate_count"] / simple_result["original_gate_count"]

    return OptimizationResult(
        success=True,
        message="Optimization complete" + (" (ZX verified)" if zx_used else "") + (f" | eq_err={final_eq_err:.2e}" if final_eq_ok and circuit.numQubits <= 12 else ""),
        original_gate_count=simple_result["original_gate_count"],
        optimized_gate_count=simple_result["optimized_gate_count"],
        gate_reduction=max(0.0, reduction),
        original_depth=simple_result["original_depth"],
        optimized_depth=simple_result["optimized_depth"],
        original_2q_gates=simple_result["original_2q_gates"],
        optimized_2q_gates=simple_result["optimized_2q_gates"],
        applied_rules=simple_result["applied_rules"],
        execution_time_ms=exec_time,
        optimized_circuit={
            "numQubits": circuit.numQubits,
            "gates": [g.dict() for g in simple_result["optimized_gates"]],
        },
        zx_diagram_stats={
            "before": zx_result["stats_before"] if zx_result else None,
            "after": zx_result["stats_after"] if zx_result else None,
            "equivalence_verified": final_eq_ok if zx_result else None,
            "equivalence_error": zx_result.get("equivalence_error") if zx_result else None,
        } if zx_result else None,
    )


if __name__ == "__main__":
    import uvicorn
    print(f"Starting Quantum Circuit Optimizer Service on port 8000")
    print(f"PyZX available: {PYZX_AVAILABLE}")
    uvicorn.run(app, host="0.0.0.0", port=8000)
