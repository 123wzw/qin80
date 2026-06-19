#pragma once

#include "types.h"
#include "quantum_gate.h"
#include "quantum_state.h"
#include <vector>
#include <string>
#include <memory>
#include <unordered_map>

namespace quantum {

class SubCircuit {
public:
    SubCircuit(const std::string& name, int num_qubits);
    
    const std::string& name() const { return name_; }
    int num_qubits() const { return num_qubits_; }
    int num_gates() const { return static_cast<int>(gates_.size()); }
    
    void addGate(std::unique_ptr<QuantumGate> gate);
    void insertGate(int index, std::unique_ptr<QuantumGate> gate);
    void removeGate(int index);
    
    const std::vector<std::unique_ptr<QuantumGate>>& gates() const { return gates_; }
    
    SimulationResult simulate(int shots = 1024, bool use_gpu = false) const;
    
private:
    std::string name_;
    int num_qubits_;
    std::vector<std::unique_ptr<QuantumGate>> gates_;
};

class QuantumCircuit {
public:
    explicit QuantumCircuit(int num_qubits, int num_clbits = 0);
    
    int num_qubits() const { return num_qubits_; }
    int num_clbits() const { return num_clbits_; }
    int num_gates() const { return static_cast<int>(gates_.size()); }
    int depth() const;
    
    void h(QubitIndex qubit);
    void x(QubitIndex qubit);
    void y(QubitIndex qubit);
    void z(QubitIndex qubit);
    void s(QubitIndex qubit);
    void t(QubitIndex qubit);
    void sdg(QubitIndex qubit);
    void tdg(QubitIndex qubit);
    void rx(QubitIndex qubit, double theta);
    void ry(QubitIndex qubit, double theta);
    void rz(QubitIndex qubit, double theta);
    void u(QubitIndex qubit, double theta, double phi, double lambda);
    void cx(QubitIndex control, QubitIndex target);
    void swap(QubitIndex q1, QubitIndex q2);
    void ccx(QubitIndex c1, QubitIndex c2, QubitIndex target);
    void barrier(const std::vector<QubitIndex>& qubits);
    void measure(QubitIndex qubit, int clbit);
    
    void addGate(std::unique_ptr<QuantumGate> gate);
    void insertGate(int index, std::unique_ptr<QuantumGate> gate);
    void removeGate(int index);
    
    void addSubCircuit(const std::string& name, int num_qubits);
    void applySubCircuit(const std::string& name, const std::vector<QubitIndex>& qubits);
    bool hasSubCircuit(const std::string& name) const;
    const SubCircuit* getSubCircuit(const std::string& name) const;
    
    const std::vector<std::unique_ptr<QuantumGate>>& gates() const { return gates_; }
    const std::unordered_map<std::string, std::unique_ptr<SubCircuit>>& subcircuits() const { return subcircuits_; }
    
    SimulationResult simulate(int shots = 1024, bool use_gpu = false) const;
    
    bool validateAgainstTopology(const DeviceTopology& topology, std::vector<std::string>* errors = nullptr) const;
    
    std::vector<GateDefinition> toDefinitions() const;
    static std::unique_ptr<QuantumCircuit> fromDefinitions(const std::vector<GateDefinition>& defs, int num_qubits);
    
private:
    int num_qubits_;
    int num_clbits_;
    std::vector<std::unique_ptr<QuantumGate>> gates_;
    std::unordered_map<std::string, std::unique_ptr<SubCircuit>> subcircuits_;
    
    void executeOnState(QuantumState& state) const;
    bool gateUsesAvailableQubits(const QuantumGate& gate, const DeviceTopology& topology) const;
    bool gateUsesConnectedQubits(const QuantumGate& gate, const DeviceTopology& topology) const;
};

} 
