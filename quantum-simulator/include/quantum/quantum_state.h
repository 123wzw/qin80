#pragma once

#include "types.h"
#include "sparse_matrix.h"
#include <vector>
#include <memory>
#include <random>

namespace quantum {

class QuantumState {
public:
    explicit QuantumState(int num_qubits);
    virtual ~QuantumState() = default;
    
    static std::unique_ptr<QuantumState> Create(int num_qubits, bool use_gpu = false);
    
    virtual void initialize();
    virtual void reset();
    
    int num_qubits() const { return num_qubits_; }
    Index size() const { return size_; }
    
    const std::vector<ComplexValue>& state_vector() const { return state_; }
    std::vector<ComplexValue>& state_vector() { return state_; }
    
    virtual void applyGate(const SparseMatrix& gate_matrix, const std::vector<QubitIndex>& qubits);
    
    void applySingleQubitGate(const SparseMatrix& gate_matrix, QubitIndex qubit);
    void applyTwoQubitGate(const SparseMatrix& gate_matrix, QubitIndex control, QubitIndex target);
    void applyThreeQubitGate(const SparseMatrix& gate_matrix, QubitIndex q1, QubitIndex q2, QubitIndex q3);
    
    double probability(Index basis_state) const;
    std::vector<std::pair<uint64_t, double>> getProbabilities(double threshold = 1e-10) const;
    
    std::vector<int> measureAll();
    int measure(QubitIndex qubit);
    
    double norm() const;
    void normalize();
    
    ComplexValue amplitude(Index basis_state) const;
    
    std::string toDebugString() const;
    
protected:
    int num_qubits_;
    Index size_;
    std::vector<ComplexValue> state_;
    std::mt19937 rng_;
    
private:
    Index applyBitMask(Index index, QubitIndex qubit, bool value) const;
    int extractBit(Index index, QubitIndex qubit) const;
};

} 
