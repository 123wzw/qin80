#pragma once

#include "types.h"
#include "sparse_matrix.h"
#include <vector>
#include <string>
#include <memory>

namespace quantum {

class QuantumGate {
public:
    QuantumGate(GateType type, const std::vector<QubitIndex>& qubits, 
                const std::vector<double>& params = {});
    
    static std::unique_ptr<QuantumGate> Create(GateType type, const std::vector<QubitIndex>& qubits,
                                               const std::vector<double>& params = {});
    
    static std::unique_ptr<QuantumGate> H(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> X(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> Y(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> Z(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> S(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> T(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> SDG(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> TDG(QubitIndex qubit);
    static std::unique_ptr<QuantumGate> RX(QubitIndex qubit, double theta);
    static std::unique_ptr<QuantumGate> RY(QubitIndex qubit, double theta);
    static std::unique_ptr<QuantumGate> RZ(QubitIndex qubit, double theta);
    static std::unique_ptr<QuantumGate> U(QubitIndex qubit, double theta, double phi, double lambda);
    static std::unique_ptr<QuantumGate> CNOT(QubitIndex control, QubitIndex target);
    static std::unique_ptr<QuantumGate> SWAP(QubitIndex q1, QubitIndex q2);
    static std::unique_ptr<QuantumGate> TOFFOLI(QubitIndex c1, QubitIndex c2, QubitIndex target);
    
    GateType type() const { return type_; }
    const std::vector<QubitIndex>& qubits() const { return qubits_; }
    const std::vector<double>& parameters() const { return parameters_; }
    int num_qubits() const { return static_cast<int>(qubits_.size()); }
    
    std::string name() const;
    std::string toQASM() const;
    
    SparseMatrix getMatrix() const;
    SparseMatrix getExpandedMatrix(int total_qubits) const;
    
    GateDefinition toDefinition() const;
    static QuantumGate fromDefinition(const GateDefinition& def);
    
private:
    GateType type_;
    std::vector<QubitIndex> qubits_;
    std::vector<double> parameters_;
    
    SparseMatrix getSingleQubitMatrix() const;
    SparseMatrix getTwoQubitMatrix() const;
    SparseMatrix getThreeQubitMatrix() const;
};

} 
