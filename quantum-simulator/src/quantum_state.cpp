#include "quantum/quantum_state.h"
#include "quantum/cuda_quantum_state.h"
#include <stdexcept>
#include <cmath>
#include <algorithm>
#include <sstream>
#include <bitset>

namespace quantum {

QuantumState::QuantumState(int num_qubits)
    : num_qubits_(num_qubits), size_(1ULL << num_qubits), rng_(std::random_device{}()) {
    if (num_qubits < 1 || num_qubits > static_cast<int>(MAX_QUBITS)) {
        throw std::invalid_argument("Number of qubits must be between 1 and " + std::to_string(MAX_QUBITS));
    }
    state_.resize(size_);
    initialize();
}

std::unique_ptr<QuantumState> QuantumState::Create(int num_qubits, bool use_gpu) {
#ifdef USE_CUDA
    if (use_gpu) {
        return std::make_unique<CUDAQuantumState>(num_qubits);
    }
#endif
    return std::make_unique<QuantumState>(num_qubits);
}

void QuantumState::initialize() {
    std::fill(state_.begin(), state_.end(), ComplexValue(0.0, 0.0));
    state_[0] = ComplexValue(1.0, 0.0);
}

void QuantumState::reset() {
    initialize();
}

Index QuantumState::applyBitMask(Index index, QubitIndex qubit, bool value) const {
    Index mask = 1ULL << (num_qubits_ - 1 - qubit);
    if (value) {
        return index | mask;
    } else {
        return index & ~mask;
    }
}

int QuantumState::extractBit(Index index, QubitIndex qubit) const {
    return (index >> (num_qubits_ - 1 - qubit)) & 1;
}

void QuantumState::applySingleQubitGate(const SparseMatrix& gate_matrix, QubitIndex qubit) {
    if (qubit < 0 || qubit >= num_qubits_) {
        throw std::invalid_argument("Invalid qubit index");
    }
    
    std::vector<ComplexValue> new_state(size_, ComplexValue(0.0, 0.0));
    Index other_mask = ~(1ULL << (num_qubits_ - 1 - qubit));
    
    for (Index i = 0; i < size_; ++i) {
        int bit = extractBit(i, qubit);
        Index base = i & other_mask;
        
        for (int b = 0; b < 2; ++b) {
            Index j = base | (static_cast<Index>(b) << (num_qubits_ - 1 - qubit));
            ComplexValue m_elem = gate_matrix.get(bit, b);
            new_state[i] = new_state[i] + m_elem * state_[j];
        }
    }
    
    state_ = std::move(new_state);
}

void QuantumState::applyTwoQubitGate(const SparseMatrix& gate_matrix, QubitIndex control, QubitIndex target) {
    if (control < 0 || control >= num_qubits_ || target < 0 || target >= num_qubits_) {
        throw std::invalid_argument("Invalid qubit index");
    }
    if (control == target) {
        throw std::invalid_argument("Control and target qubits must be different");
    }
    
    int high_q = std::max(control, target);
    int low_q = std::min(control, target);
    
    Index mask_high = 1ULL << (num_qubits_ - 1 - high_q);
    Index mask_low = 1ULL << (num_qubits_ - 1 - low_q);
    Index other_mask = ~(mask_high | mask_low);
    
    std::vector<ComplexValue> new_state(size_, ComplexValue(0.0, 0.0));
    
    for (Index i = 0; i < size_; ++i) {
        int bit_high = (i & mask_high) ? 1 : 0;
        int bit_low = (i & mask_low) ? 1 : 0;
        
        int row;
        if (control < target) {
            row = bit_high * 2 + bit_low;
        } else {
            row = bit_low * 2 + bit_high;
        }
        
        Index base = i & other_mask;
        
        for (int b0 = 0; b0 < 2; ++b0) {
            for (int b1 = 0; b1 < 2; ++b1) {
                int col = b0 * 2 + b1;
                Index j = base;
                if (control < target) {
                    j |= (static_cast<Index>(b0) << (num_qubits_ - 1 - control));
                    j |= (static_cast<Index>(b1) << (num_qubits_ - 1 - target));
                } else {
                    j |= (static_cast<Index>(b1) << (num_qubits_ - 1 - control));
                    j |= (static_cast<Index>(b0) << (num_qubits_ - 1 - target));
                }
                ComplexValue m_elem = gate_matrix.get(row, col);
                new_state[i] = new_state[i] + m_elem * state_[j];
            }
        }
    }
    
    state_ = std::move(new_state);
}

void QuantumState::applyThreeQubitGate(const SparseMatrix& gate_matrix, QubitIndex q1, QubitIndex q2, QubitIndex q3) {
    if (q1 < 0 || q1 >= num_qubits_ || q2 < 0 || q2 >= num_qubits_ || q3 < 0 || q3 >= num_qubits_) {
        throw std::invalid_argument("Invalid qubit index");
    }
    
    int qbits[3] = {q1, q2, q3};
    int sorted_q[3] = {q1, q2, q3};
    std::sort(sorted_q, sorted_q + 3);
    
    Index masks[3];
    for (int i = 0; i < 3; ++i) {
        masks[i] = 1ULL << (num_qubits_ - 1 - qbits[i]);
    }
    
    Index other_mask = ~(masks[0] | masks[1] | masks[2]);
    
    std::vector<ComplexValue> new_state(size_, ComplexValue(0.0, 0.0));
    
    for (Index i = 0; i < size_; ++i) {
        int bits[3];
        for (int k = 0; k < 3; ++k) {
            bits[k] = (i & masks[k]) ? 1 : 0;
        }
        int row = bits[0] * 4 + bits[1] * 2 + bits[2];
        
        Index base = i & other_mask;
        
        for (int b0 = 0; b0 < 2; ++b0) {
            for (int b1 = 0; b1 < 2; ++b1) {
                for (int b2 = 0; b2 < 2; ++b2) {
                    int col = b0 * 4 + b1 * 2 + b2;
                    Index j = base;
                    int bs[3] = {b0, b1, b2};
                    for (int k = 0; k < 3; ++k) {
                        j |= (static_cast<Index>(bs[k]) << (num_qubits_ - 1 - qbits[k]));
                    }
                    ComplexValue m_elem = gate_matrix.get(row, col);
                    new_state[i] = new_state[i] + m_elem * state_[j];
                }
            }
        }
    }
    
    state_ = std::move(new_state);
}

void QuantumState::applyGate(const SparseMatrix& gate_matrix, const std::vector<QubitIndex>& qubits) {
    if (qubits.size() == 1) {
        applySingleQubitGate(gate_matrix, qubits[0]);
    } else if (qubits.size() == 2) {
        applyTwoQubitGate(gate_matrix, qubits[0], qubits[1]);
    } else if (qubits.size() == 3) {
        applyThreeQubitGate(gate_matrix, qubits[0], qubits[1], qubits[2]);
    } else {
        throw std::invalid_argument("Only 1, 2, or 3 qubit gates supported");
    }
}

double QuantumState::probability(Index basis_state) const {
    if (basis_state >= size_) {
        throw std::out_of_range("Basis state index out of range");
    }
    const auto& amp = state_[basis_state];
    return amp.real * amp.real + amp.imag * amp.imag;
}

std::vector<std::pair<uint64_t, double>> QuantumState::getProbabilities(double threshold) const {
    std::vector<std::pair<uint64_t, double>> probs;
    for (Index i = 0; i < size_; ++i) {
        double p = probability(i);
        if (p > threshold) {
            probs.emplace_back(static_cast<uint64_t>(i), p);
        }
    }
    
    std::sort(probs.begin(), probs.end(),
              [](const auto& a, const auto& b) { return a.second > b.second; });
    
    return probs;
}

std::vector<int> QuantumState::measureAll() {
    double r = std::uniform_real_distribution<double>(0.0, 1.0)(rng_);
    double cumulative = 0.0;
    Index result = 0;
    
    for (Index i = 0; i < size_; ++i) {
        cumulative += probability(i);
        if (r <= cumulative) {
            result = i;
            break;
        }
    }
    
    std::fill(state_.begin(), state_.end(), ComplexValue(0.0, 0.0));
    state_[result] = ComplexValue(1.0, 0.0);
    
    std::vector<int> measurements(num_qubits_);
    for (int q = 0; q < num_qubits_; ++q) {
        measurements[q] = extractBit(result, q);
    }
    
    return measurements;
}

int QuantumState::measure(QubitIndex qubit) {
    if (qubit < 0 || qubit >= num_qubits_) {
        throw std::invalid_argument("Invalid qubit index");
    }
    
    double prob_0 = 0.0;
    Index mask = 1ULL << (num_qubits_ - 1 - qubit);
    
    for (Index i = 0; i < size_; ++i) {
        if ((i & mask) == 0) {
            prob_0 += probability(i);
        }
    }
    
    double r = std::uniform_real_distribution<double>(0.0, 1.0)(rng_);
    int result = (r > prob_0) ? 1 : 0;
    
    double norm_factor = std::sqrt(result == 0 ? prob_0 : (1.0 - prob_0));
    if (norm_factor < 1e-15) norm_factor = 1.0;
    
    for (Index i = 0; i < size_; ++i) {
        int bit = (i & mask) ? 1 : 0;
        if (bit != result) {
            state_[i] = ComplexValue(0.0, 0.0);
        } else {
            state_[i].real /= norm_factor;
            state_[i].imag /= norm_factor;
        }
    }
    
    return result;
}

double QuantumState::norm() const {
    double sum = 0.0;
    for (const auto& amp : state_) {
        sum += amp.real * amp.real + amp.imag * amp.imag;
    }
    return std::sqrt(sum);
}

void QuantumState::normalize() {
    double n = norm();
    if (n > 1e-15) {
        for (auto& amp : state_) {
            amp.real /= n;
            amp.imag /= n;
        }
    }
}

ComplexValue QuantumState::amplitude(Index basis_state) const {
    if (basis_state >= size_) {
        throw std::out_of_range("Basis state index out of range");
    }
    return state_[basis_state];
}

std::string QuantumState::toDebugString() const {
    std::ostringstream oss;
    auto probs = getProbabilities(1e-6);
    for (const auto& [state, prob] : probs) {
        oss << "|" << std::bitset<8>(state).to_string().substr(8 - num_qubits_) << "> : "
            << std::sqrt(prob) * (state_[state].real < 0 ? -1 : 1) << "\n";
    }
    return oss.str();
}

} 
