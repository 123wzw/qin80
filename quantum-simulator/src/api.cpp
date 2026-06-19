#include "quantum/api.h"
#include "quantum/quantum_state.h"
#include "quantum/quantum_circuit.h"
#include "quantum/qasm_exporter.h"
#include "quantum/quantum_gate.h"
#include <cstring>
#include <cstdlib>
#include <unordered_map>
#include <string>

using namespace quantum;

struct QSim_State {
    std::unique_ptr<QuantumState> state;
};

struct QSim_Circuit {
    std::unique_ptr<QuantumCircuit> circuit;
};

static GateType gateNameToType(const char* name) {
    static const std::unordered_map<std::string, GateType> map = {
        {"h", GateType::H}, {"x", GateType::X}, {"y", GateType::Y}, {"z", GateType::Z},
        {"s", GateType::S}, {"t", GateType::T}, {"sdg", GateType::SDG}, {"tdg", GateType::TDG},
        {"rx", GateType::RX}, {"ry", GateType::RY}, {"rz", GateType::RZ}, {"u", GateType::U},
        {"cx", GateType::CNOT}, {"cnot", GateType::CNOT},
        {"swap", GateType::SWAP}, {"ccx", GateType::TOFFOLI}, {"toffoli", GateType::TOFFOLI}
    };
    auto it = map.find(name);
    return it != map.end() ? it->second : GateType::H;
}

QSim_State* qsim_state_create(int num_qubits, int use_gpu) {
    try {
        QSim_State* s = new QSim_State();
        s->state = QuantumState::Create(num_qubits, use_gpu != 0);
        return s;
    } catch (...) {
        return nullptr;
    }
}

void qsim_state_destroy(QSim_State* state) {
    delete state;
}

int qsim_state_apply_gate(QSim_State* state, const char* gate_name,
                          const int* qubits, int num_qubits,
                          const double* params, int num_params) {
    try {
        std::vector<QubitIndex> qs(qubits, qubits + num_qubits);
        std::vector<double> ps(params, params + num_params);
        auto gate = QuantumGate::Create(gateNameToType(gate_name), qs, ps);
        state->state->applyGate(gate->getMatrix(), qs);
        return 1;
    } catch (...) {
        return 0;
    }
}

int qsim_state_measure(QSim_State* state, int qubit) {
    try {
        return state->state->measure(qubit);
    } catch (...) {
        return -1;
    }
}

int* qsim_state_measure_all(QSim_State* state) {
    try {
        auto results = state->state->measureAll();
        int* arr = static_cast<int*>(malloc(results.size() * sizeof(int)));
        for (size_t i = 0; i < results.size(); ++i) arr[i] = results[i];
        return arr;
    } catch (...) {
        return nullptr;
    }
}

QSim_SimulationResult qsim_state_get_result(QSim_State* state) {
    QSim_SimulationResult result = {};
    try {
        const auto& sv = state->state->state_vector();
        result.state_size = sv.size();
        result.state_vector = static_cast<QSim_Complex*>(malloc(sv.size() * sizeof(QSim_Complex)));
        for (size_t i = 0; i < sv.size(); ++i) {
            result.state_vector[i].real = sv[i].real;
            result.state_vector[i].imag = sv[i].imag;
        }
        
        auto probs = state->state->getProbabilities();
        result.num_probabilities = static_cast<int>(probs.size());
        result.probabilities = static_cast<QSim_Probability*>(malloc(probs.size() * sizeof(QSim_Probability)));
        for (size_t i = 0; i < probs.size(); ++i) {
            result.probabilities[i].basis_state = probs[i].first;
            result.probabilities[i].probability = probs[i].second;
        }
        
        result.success = 1;
    } catch (const std::exception& e) {
        result.success = 0;
        strncpy(result.error_message, e.what(), sizeof(result.error_message) - 1);
    }
    return result;
}

void qsim_free_simulation_result(QSim_SimulationResult* result) {
    if (result->state_vector) free(result->state_vector);
    if (result->probabilities) free(result->probabilities);
    result->state_vector = nullptr;
    result->probabilities = nullptr;
}

QSim_Circuit* qsim_circuit_create(int num_qubits, int num_clbits) {
    try {
        QSim_Circuit* c = new QSim_Circuit();
        c->circuit = std::make_unique<QuantumCircuit>(num_qubits, num_clbits);
        return c;
    } catch (...) {
        return nullptr;
    }
}

void qsim_circuit_destroy(QSim_Circuit* circuit) {
    delete circuit;
}

int qsim_circuit_add_gate(QSim_Circuit* circuit, const char* gate_name,
                          const int* qubits, int num_qubits,
                          const double* params, int num_params) {
    try {
        std::vector<QubitIndex> qs(qubits, qubits + num_qubits);
        std::vector<double> ps(params, params + num_params);
        circuit->circuit->addGate(QuantumGate::Create(gateNameToType(gate_name), qs, ps));
        return 1;
    } catch (...) {
        return 0;
    }
}

QSim_SimulationResult qsim_circuit_simulate(QSim_Circuit* circuit, int shots, int use_gpu) {
    QSim_SimulationResult result = {};
    try {
        auto sim = circuit->circuit->simulate(shots, use_gpu != 0);
        
        result.state_size = sim.state_vector.size();
        result.state_vector = static_cast<QSim_Complex*>(malloc(sim.state_vector.size() * sizeof(QSim_Complex)));
        for (size_t i = 0; i < sim.state_vector.size(); ++i) {
            result.state_vector[i].real = sim.state_vector[i].real;
            result.state_vector[i].imag = sim.state_vector[i].imag;
        }
        
        result.num_probabilities = static_cast<int>(sim.measurement_probabilities.size());
        result.probabilities = static_cast<QSim_Probability*>(
            malloc(sim.measurement_probabilities.size() * sizeof(QSim_Probability)));
        for (size_t i = 0; i < sim.measurement_probabilities.size(); ++i) {
            result.probabilities[i].basis_state = sim.measurement_probabilities[i].first;
            result.probabilities[i].probability = sim.measurement_probabilities[i].second;
        }
        
        result.execution_time_ms = sim.execution_time_ms;
        result.memory_usage_mb = sim.memory_usage_mb;
        result.used_gpu = sim.used_gpu ? 1 : 0;
        result.success = 1;
    } catch (const std::exception& e) {
        result.success = 0;
        strncpy(result.error_message, e.what(), sizeof(result.error_message) - 1);
    }
    return result;
}

char* qsim_circuit_to_qasm(QSim_Circuit* circuit) {
    try {
        std::string qasm = QASMExporter::toQASM(*circuit->circuit);
        char* str = static_cast<char*>(malloc(qasm.size() + 1));
        strcpy(str, qasm.c_str());
        return str;
    } catch (...) {
        return nullptr;
    }
}

QSim_Circuit* qsim_circuit_from_qasm(const char* qasm_code) {
    try {
        auto qc = QASMExporter::fromQASM(qasm_code);
        QSim_Circuit* c = new QSim_Circuit();
        c->circuit = std::move(qc);
        return c;
    } catch (...) {
        return nullptr;
    }
}

char* qsim_circuit_to_qiskit(QSim_Circuit* circuit) {
    try {
        std::string code = QASMExporter::toQiskit(*circuit->circuit);
        char* str = static_cast<char*>(malloc(code.size() + 1));
        strcpy(str, code.c_str());
        return str;
    } catch (...) {
        return nullptr;
    }
}

void qsim_free_string(char* str) {
    free(str);
}

int qsim_circuit_add_subcircuit(QSim_Circuit* circuit, const char* name, int num_qubits) {
    try {
        circuit->circuit->addSubCircuit(name, num_qubits);
        return 1;
    } catch (...) {
        return 0;
    }
}

int qsim_circuit_apply_subcircuit(QSim_Circuit* circuit, const char* name,
                                  const int* qubits, int num_qubits) {
    try {
        std::vector<QubitIndex> qs(qubits, qubits + num_qubits);
        circuit->circuit->applySubCircuit(name, qs);
        return 1;
    } catch (...) {
        return 0;
    }
}
