#pragma once

#include <complex>
#include <vector>
#include <cstdint>
#include <memory>
#include <string>
#include <unordered_map>

namespace quantum {

using Complex = std::complex<double>;
using Index = uint64_t;
using QubitIndex = int32_t;

constexpr Index MAX_QUBITS = 30;
constexpr Index MAX_STATE_SIZE = 1ULL << MAX_QUBITS;

struct ComplexValue {
    double real;
    double imag;
    
    ComplexValue() : real(0.0), imag(0.0) {}
    ComplexValue(double r, double i) : real(r), imag(i) {}
    ComplexValue(const Complex& c) : real(c.real()), imag(c.imag()) {}
    
    operator Complex() const { return Complex(real, imag); }
    
    ComplexValue operator+(const ComplexValue& other) const {
        return ComplexValue(real + other.real, imag + other.imag);
    }
    
    ComplexValue operator*(const ComplexValue& other) const {
        return ComplexValue(
            real * other.real - imag * other.imag,
            real * other.imag + imag * other.real
        );
    }
    
    ComplexValue& operator*=(double scalar) {
        real *= scalar;
        imag *= scalar;
        return *this;
    }
};

enum class GateType {
    H,      
    X,      
    Y,      
    Z,      
    S,      
    T,      
    SDG,    
    TDG,    
    RX,     
    RY,     
    RZ,     
    U,      
    CNOT,   
    SWAP,   
    TOFFOLI,
    SUB_CIRCUIT,
    MEASURE,
    BARRIER
};

struct GateDefinition {
    GateType type;
    std::string name;
    std::vector<QubitIndex> qubits;
    std::vector<double> parameters;
    std::string sub_circuit_name;
};

struct DeviceTopology {
    std::string name;
    int num_qubits;
    std::vector<std::pair<int, int>> edges;
    std::vector<std::string> qubit_names;
    std::unordered_map<std::string, double> gate_errors;
    std::unordered_map<int, double> t1_times;
    std::unordered_map<int, double> t2_times;
};

struct SimulationResult {
    std::vector<ComplexValue> state_vector;
    std::vector<std::pair<uint64_t, double>> measurement_probabilities;
    double execution_time_ms;
    int memory_usage_mb;
    bool used_gpu;
};

struct FidelityReport {
    double average_fidelity;
    std::vector<double> per_qubit_fidelity;
    double gate_error_rate;
    double decoherence_error;
    std::string noise_model;
    int total_shots;
};

} 
