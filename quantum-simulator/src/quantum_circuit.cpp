#include "quantum/quantum_circuit.h"
#include <chrono>
#include <stdexcept>
#include <algorithm>
#include <set>

namespace quantum {

SubCircuit::SubCircuit(const std::string& name, int num_qubits)
    : name_(name), num_qubits_(num_qubits) {}

void SubCircuit::addGate(std::unique_ptr<QuantumGate> gate) {
    gates_.push_back(std::move(gate));
}

void SubCircuit::insertGate(int index, std::unique_ptr<QuantumGate> gate) {
    if (index < 0 || index > static_cast<int>(gates_.size())) {
        throw std::out_of_range("Gate index out of range");
    }
    gates_.insert(gates_.begin() + index, std::move(gate));
}

void SubCircuit::removeGate(int index) {
    if (index < 0 || index >= static_cast<int>(gates_.size())) {
        throw std::out_of_range("Gate index out of range");
    }
    gates_.erase(gates_.begin() + index);
}

SimulationResult SubCircuit::simulate(int shots, bool use_gpu) const {
    auto state = QuantumState::Create(num_qubits_, use_gpu);
    
    auto start = std::chrono::high_resolution_clock::now();
    
    for (const auto& gate : gates_) {
        if (gate->type() != GateType::MEASURE && gate->type() != GateType::BARRIER) {
            auto matrix = gate->getMatrix();
            state->applyGate(matrix, gate->qubits());
        }
    }
    
    auto end = std::chrono::high_resolution_clock::now();
    auto duration = std::chrono::duration<double, std::milli>(end - start);
    
    SimulationResult result;
    result.state_vector = state->state_vector();
    result.measurement_probabilities = state->getProbabilities();
    result.execution_time_ms = duration.count();
    result.memory_usage_mb = static_cast<int>((1ULL << num_qubits_) * sizeof(ComplexValue) / (1024 * 1024));
    result.used_gpu = use_gpu;
    
    return result;
}

QuantumCircuit::QuantumCircuit(int num_qubits, int num_clbits)
    : num_qubits_(num_qubits), num_clbits_(num_clbits) {
    if (num_qubits < 1 || num_qubits > static_cast<int>(MAX_QUBITS)) {
        throw std::invalid_argument("Invalid number of qubits");
    }
}

int QuantumCircuit::depth() const {
    std::vector<int> qubit_depth(num_qubits_, 0);
    
    for (const auto& gate : gates_) {
        if (gate->type() == GateType::BARRIER) continue;
        
        int max_depth = 0;
        for (auto q : gate->qubits()) {
            if (q >= 0 && q < num_qubits_) {
                max_depth = std::max(max_depth, qubit_depth[q]);
            }
        }
        for (auto q : gate->qubits()) {
            if (q >= 0 && q < num_qubits_) {
                qubit_depth[q] = max_depth + 1;
            }
        }
    }
    
    int max_depth = 0;
    for (int d : qubit_depth) max_depth = std::max(max_depth, d);
    return max_depth;
}

void QuantumCircuit::h(QubitIndex qubit) { addGate(QuantumGate::H(qubit)); }
void QuantumCircuit::x(QubitIndex qubit) { addGate(QuantumGate::X(qubit)); }
void QuantumCircuit::y(QubitIndex qubit) { addGate(QuantumGate::Y(qubit)); }
void QuantumCircuit::z(QubitIndex qubit) { addGate(QuantumGate::Z(qubit)); }
void QuantumCircuit::s(QubitIndex qubit) { addGate(QuantumGate::S(qubit)); }
void QuantumCircuit::t(QubitIndex qubit) { addGate(QuantumGate::T(qubit)); }
void QuantumCircuit::sdg(QubitIndex qubit) { addGate(QuantumGate::SDG(qubit)); }
void QuantumCircuit::tdg(QubitIndex qubit) { addGate(QuantumGate::TDG(qubit)); }
void QuantumCircuit::rx(QubitIndex qubit, double theta) { addGate(QuantumGate::RX(qubit, theta)); }
void QuantumCircuit::ry(QubitIndex qubit, double theta) { addGate(QuantumGate::RY(qubit, theta)); }
void QuantumCircuit::rz(QubitIndex qubit, double theta) { addGate(QuantumGate::RZ(qubit, theta)); }
void QuantumCircuit::u(QubitIndex qubit, double theta, double phi, double lambda) {
    addGate(QuantumGate::U(qubit, theta, phi, lambda));
}
void QuantumCircuit::cx(QubitIndex control, QubitIndex target) { addGate(QuantumGate::CNOT(control, target)); }
void QuantumCircuit::swap(QubitIndex q1, QubitIndex q2) { addGate(QuantumGate::SWAP(q1, q2)); }
void QuantumCircuit::ccx(QubitIndex c1, QubitIndex c2, QubitIndex target) {
    addGate(QuantumGate::TOFFOLI(c1, c2, target));
}

void QuantumCircuit::barrier(const std::vector<QubitIndex>& qubits) {
    auto gate = std::make_unique<QuantumGate>(GateType::BARRIER, qubits);
    gates_.push_back(std::move(gate));
}

void QuantumCircuit::measure(QubitIndex qubit, int clbit) {
    auto gate = std::make_unique<QuantumGate>(GateType::MEASURE, std::vector<QubitIndex>{qubit},
                                               std::vector<double>{static_cast<double>(clbit)});
    gates_.push_back(std::move(gate));
}

void QuantumCircuit::addGate(std::unique_ptr<QuantumGate> gate) {
    for (auto q : gate->qubits()) {
        if (q < 0 || q >= num_qubits_) {
            throw std::invalid_argument("Gate qubit index out of range");
        }
    }
    gates_.push_back(std::move(gate));
}

void QuantumCircuit::insertGate(int index, std::unique_ptr<QuantumGate> gate) {
    if (index < 0 || index > static_cast<int>(gates_.size())) {
        throw std::out_of_range("Gate index out of range");
    }
    gates_.insert(gates_.begin() + index, std::move(gate));
}

void QuantumCircuit::removeGate(int index) {
    if (index < 0 || index >= static_cast<int>(gates_.size())) {
        throw std::out_of_range("Gate index out of range");
    }
    gates_.erase(gates_.begin() + index);
}

void QuantumCircuit::addSubCircuit(const std::string& name, int num_qubits) {
    subcircuits_[name] = std::make_unique<SubCircuit>(name, num_qubits);
}

void QuantumCircuit::applySubCircuit(const std::string& name, const std::vector<QubitIndex>& qubits) {
    auto it = subcircuits_.find(name);
    if (it == subcircuits_.end()) {
        throw std::invalid_argument("Sub-circuit not found: " + name);
    }
    
    auto gate = std::make_unique<QuantumGate>(GateType::SUB_CIRCUIT, qubits);
    GateDefinition def = gate->toDefinition();
    def.sub_circuit_name = name;
    gates_.push_back(std::make_unique<QuantumGate>(QuantumGate::fromDefinition(def)));
}

bool QuantumCircuit::hasSubCircuit(const std::string& name) const {
    return subcircuits_.find(name) != subcircuits_.end();
}

const SubCircuit* QuantumCircuit::getSubCircuit(const std::string& name) const {
    auto it = subcircuits_.find(name);
    return it != subcircuits_.end() ? it->second.get() : nullptr;
}

void QuantumCircuit::executeOnState(QuantumState& state) const {
    for (const auto& gate : gates_) {
        if (gate->type() == GateType::MEASURE) {
            if (!gate->qubits().empty()) {
                state.measure(gate->qubits()[0]);
            }
        } else if (gate->type() == GateType::SUB_CIRCUIT) {
            GateDefinition def = gate->toDefinition();
            auto sub = getSubCircuit(def.sub_circuit_name);
            if (sub) {
                for (const auto& sub_gate : sub->gates()) {
                    auto matrix = sub_gate->getMatrix();
                    std::vector<QubitIndex> mapped_qubits;
                    for (auto sq : sub_gate->qubits()) {
                        if (sq < static_cast<int>(gate->qubits().size())) {
                            mapped_qubits.push_back(gate->qubits()[sq]);
                        }
                    }
                    if (!mapped_qubits.empty()) {
                        state.applyGate(matrix, mapped_qubits);
                    }
                }
            }
        } else if (gate->type() != GateType::BARRIER) {
            auto matrix = gate->getMatrix();
            state.applyGate(matrix, gate->qubits());
        }
    }
}

SimulationResult QuantumCircuit::simulate(int shots, bool use_gpu) const {
    auto state = QuantumState::Create(num_qubits_, use_gpu);
    
    auto start = std::chrono::high_resolution_clock::now();
    
    executeOnState(*state);
    
    auto end = std::chrono::high_resolution_clock::now();
    auto duration = std::chrono::duration<double, std::milli>(end - start);
    
    SimulationResult result;
    result.state_vector = state->state_vector();
    result.measurement_probabilities = state->getProbabilities();
    result.execution_time_ms = duration.count();
    result.memory_usage_mb = static_cast<int>((1ULL << num_qubits_) * sizeof(ComplexValue) / (1024 * 1024));
    result.used_gpu = use_gpu;
    
    return result;
}

bool QuantumCircuit::gateUsesAvailableQubits(const QuantumGate& gate, const DeviceTopology& topology) const {
    for (auto q : gate.qubits()) {
        if (q < 0 || q >= topology.num_qubits) return false;
    }
    return true;
}

bool QuantumCircuit::gateUsesConnectedQubits(const QuantumGate& gate, const DeviceTopology& topology) const {
    if (gate.qubits().size() < 2) return true;
    
    std::set<std::pair<int, int>> edge_set;
    for (const auto& [a, b] : topology.edges) {
        edge_set.insert({std::min(a, b), std::max(a, b)});
    }
    
    const auto& qs = gate.qubits();
    for (size_t i = 0; i < qs.size(); ++i) {
        for (size_t j = i + 1; j < qs.size(); ++j) {
            int a = std::min(qs[i], qs[j]);
            int b = std::max(qs[i], qs[j]);
            if (edge_set.find({a, b}) == edge_set.end()) {
                return false;
            }
        }
    }
    return true;
}

bool QuantumCircuit::validateAgainstTopology(const DeviceTopology& topology, std::vector<std::string>* errors) const {
    bool valid = true;
    
    if (num_qubits_ > topology.num_qubits) {
        if (errors) errors->push_back("Circuit uses " + std::to_string(num_qubits_) + 
                                      " qubits but device only has " + std::to_string(topology.num_qubits));
        valid = false;
    }
    
    for (size_t i = 0; i < gates_.size(); ++i) {
        const auto& gate = gates_[i];
        if (!gateUsesAvailableQubits(*gate, topology)) {
            if (errors) errors->push_back("Gate " + std::to_string(i) + " (" + gate->name() + 
                                          ") uses qubits not available on device");
            valid = false;
        }
        if (!gateUsesConnectedQubits(*gate, topology)) {
            if (errors) errors->push_back("Gate " + std::to_string(i) + " (" + gate->name() + 
                                          ") uses qubits that are not connected on device topology");
            valid = false;
        }
    }
    
    return valid;
}

std::vector<GateDefinition> QuantumCircuit::toDefinitions() const {
    std::vector<GateDefinition> defs;
    for (const auto& gate : gates_) {
        defs.push_back(gate->toDefinition());
    }
    return defs;
}

std::unique_ptr<QuantumCircuit> QuantumCircuit::fromDefinitions(const std::vector<GateDefinition>& defs, int num_qubits) {
    auto circuit = std::make_unique<QuantumCircuit>(num_qubits);
    for (const auto& def : defs) {
        circuit->addGate(std::make_unique<QuantumGate>(QuantumGate::fromDefinition(def)));
    }
    return circuit;
}

} 
