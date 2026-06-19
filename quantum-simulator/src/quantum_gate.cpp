#include "quantum/quantum_gate.h"
#include <cmath>
#include <sstream>
#include <stdexcept>
#include <numbers>

namespace quantum {

using Mat2 = std::vector<std::vector<ComplexValue>>;

static const double SQRT_2_INV = 1.0 / std::sqrt(2.0);

QuantumGate::QuantumGate(GateType type, const std::vector<QubitIndex>& qubits, const std::vector<double>& params)
    : type_(type), qubits_(qubits), parameters_(params) {}

std::unique_ptr<QuantumGate> QuantumGate::Create(GateType type, const std::vector<QubitIndex>& qubits,
                                                  const std::vector<double>& params) {
    return std::make_unique<QuantumGate>(type, qubits, params);
}

std::unique_ptr<QuantumGate> QuantumGate::H(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::H, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::X(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::X, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::Y(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::Y, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::Z(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::Z, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::S(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::S, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::T(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::T, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::SDG(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::SDG, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::TDG(QubitIndex qubit) {
    return std::make_unique<QuantumGate>(GateType::TDG, std::vector<QubitIndex>{qubit});
}
std::unique_ptr<QuantumGate> QuantumGate::RX(QubitIndex qubit, double theta) {
    return std::make_unique<QuantumGate>(GateType::RX, std::vector<QubitIndex>{qubit}, std::vector<double>{theta});
}
std::unique_ptr<QuantumGate> QuantumGate::RY(QubitIndex qubit, double theta) {
    return std::make_unique<QuantumGate>(GateType::RY, std::vector<QubitIndex>{qubit}, std::vector<double>{theta});
}
std::unique_ptr<QuantumGate> QuantumGate::RZ(QubitIndex qubit, double theta) {
    return std::make_unique<QuantumGate>(GateType::RZ, std::vector<QubitIndex>{qubit}, std::vector<double>{theta});
}
std::unique_ptr<QuantumGate> QuantumGate::U(QubitIndex qubit, double theta, double phi, double lambda) {
    return std::make_unique<QuantumGate>(GateType::U, std::vector<QubitIndex>{qubit}, 
                                          std::vector<double>{theta, phi, lambda});
}
std::unique_ptr<QuantumGate> QuantumGate::CNOT(QubitIndex control, QubitIndex target) {
    return std::make_unique<QuantumGate>(GateType::CNOT, std::vector<QubitIndex>{control, target});
}
std::unique_ptr<QuantumGate> QuantumGate::SWAP(QubitIndex q1, QubitIndex q2) {
    return std::make_unique<QuantumGate>(GateType::SWAP, std::vector<QubitIndex>{q1, q2});
}
std::unique_ptr<QuantumGate> QuantumGate::TOFFOLI(QubitIndex c1, QubitIndex c2, QubitIndex target) {
    return std::make_unique<QuantumGate>(GateType::TOFFOLI, std::vector<QubitIndex>{c1, c2, target});
}

std::string QuantumGate::name() const {
    switch (type_) {
        case GateType::H: return "h";
        case GateType::X: return "x";
        case GateType::Y: return "y";
        case GateType::Z: return "z";
        case GateType::S: return "s";
        case GateType::T: return "t";
        case GateType::SDG: return "sdg";
        case GateType::TDG: return "tdg";
        case GateType::RX: return "rx";
        case GateType::RY: return "ry";
        case GateType::RZ: return "rz";
        case GateType::U: return "u";
        case GateType::CNOT: return "cx";
        case GateType::SWAP: return "swap";
        case GateType::TOFFOLI: return "ccx";
        case GateType::SUB_CIRCUIT: return "subcircuit";
        case GateType::MEASURE: return "measure";
        case GateType::BARRIER: return "barrier";
        default: return "unknown";
    }
}

SparseMatrix QuantumGate::getSingleQubitMatrix() const {
    Mat2 m(2, std::vector<ComplexValue>(2, ComplexValue(0, 0)));
    const double PI = std::numbers::pi_v<double>;
    
    switch (type_) {
        case GateType::H:
            m[0][0] = ComplexValue(SQRT_2_INV, 0);
            m[0][1] = ComplexValue(SQRT_2_INV, 0);
            m[1][0] = ComplexValue(SQRT_2_INV, 0);
            m[1][1] = ComplexValue(-SQRT_2_INV, 0);
            break;
        case GateType::X:
            m[0][1] = ComplexValue(1, 0);
            m[1][0] = ComplexValue(1, 0);
            break;
        case GateType::Y:
            m[0][1] = ComplexValue(0, -1);
            m[1][0] = ComplexValue(0, 1);
            break;
        case GateType::Z:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(-1, 0);
            break;
        case GateType::S:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(0, 1);
            break;
        case GateType::SDG:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(0, -1);
            break;
        case GateType::T:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(SQRT_2_INV, SQRT_2_INV);
            break;
        case GateType::TDG:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(SQRT_2_INV, -SQRT_2_INV);
            break;
        case GateType::RX: {
            double theta = parameters_.empty() ? 0 : parameters_[0];
            m[0][0] = ComplexValue(std::cos(theta / 2), 0);
            m[0][1] = ComplexValue(0, -std::sin(theta / 2));
            m[1][0] = ComplexValue(0, -std::sin(theta / 2));
            m[1][1] = ComplexValue(std::cos(theta / 2), 0);
            break;
        }
        case GateType::RY: {
            double theta = parameters_.empty() ? 0 : parameters_[0];
            m[0][0] = ComplexValue(std::cos(theta / 2), 0);
            m[0][1] = ComplexValue(-std::sin(theta / 2), 0);
            m[1][0] = ComplexValue(std::sin(theta / 2), 0);
            m[1][1] = ComplexValue(std::cos(theta / 2), 0);
            break;
        }
        case GateType::RZ: {
            double theta = parameters_.empty() ? 0 : parameters_[0];
            m[0][0] = ComplexValue(std::cos(theta / 2), -std::sin(theta / 2));
            m[1][1] = ComplexValue(std::cos(theta / 2), std::sin(theta / 2));
            break;
        }
        case GateType::U: {
            double theta = parameters_.size() > 0 ? parameters_[0] : 0;
            double phi = parameters_.size() > 1 ? parameters_[1] : 0;
            double lambda = parameters_.size() > 2 ? parameters_[2] : 0;
            m[0][0] = ComplexValue(std::cos(theta / 2), 0);
            m[0][1] = ComplexValue(-std::cos(lambda) * std::sin(theta / 2), 
                                   -std::sin(lambda) * std::sin(theta / 2));
            m[1][0] = ComplexValue(std::cos(phi) * std::sin(theta / 2), 
                                   std::sin(phi) * std::sin(theta / 2));
            m[1][1] = ComplexValue(std::cos(phi + lambda) * std::cos(theta / 2),
                                   std::sin(phi + lambda) * std::cos(theta / 2));
            break;
        }
        default:
            m[0][0] = ComplexValue(1, 0);
            m[1][1] = ComplexValue(1, 0);
    }
    
    return SparseMatrix::FromDense(m);
}

SparseMatrix QuantumGate::getTwoQubitMatrix() const {
    Mat2 m(4, std::vector<ComplexValue>(4, ComplexValue(0, 0)));
    
    switch (type_) {
        case GateType::CNOT:
            for (int i = 0; i < 4; ++i) m[i][i] = ComplexValue(1, 0);
            m[2][2] = ComplexValue(0, 0);
            m[3][3] = ComplexValue(0, 0);
            m[2][3] = ComplexValue(1, 0);
            m[3][2] = ComplexValue(1, 0);
            break;
        case GateType::SWAP:
            m[0][0] = ComplexValue(1, 0);
            m[3][3] = ComplexValue(1, 0);
            m[1][2] = ComplexValue(1, 0);
            m[2][1] = ComplexValue(1, 0);
            break;
        default:
            for (int i = 0; i < 4; ++i) m[i][i] = ComplexValue(1, 0);
    }
    
    return SparseMatrix::FromDense(m);
}

SparseMatrix QuantumGate::getThreeQubitMatrix() const {
    Mat2 m(8, std::vector<ComplexValue>(8, ComplexValue(0, 0)));
    
    for (int i = 0; i < 8; ++i) m[i][i] = ComplexValue(1, 0);
    
    if (type_ == GateType::TOFFOLI) {
        m[6][6] = ComplexValue(0, 0);
        m[7][7] = ComplexValue(0, 0);
        m[6][7] = ComplexValue(1, 0);
        m[7][6] = ComplexValue(1, 0);
    }
    
    return SparseMatrix::FromDense(m);
}

SparseMatrix QuantumGate::getMatrix() const {
    switch (qubits_.size()) {
        case 1: return getSingleQubitMatrix();
        case 2: return getTwoQubitMatrix();
        case 3: return getThreeQubitMatrix();
        default:
            throw std::runtime_error("Unsupported gate size");
    }
}

SparseMatrix QuantumGate::getExpandedMatrix(int total_qubits) const {
    SparseMatrix result = getMatrix();
    
    if (total_qubits == static_cast<int>(qubits_.size())) {
        return result;
    }
    
    int used_mask = 0;
    for (auto q : qubits_) used_mask |= (1 << q);
    
    for (int q = 0; q < total_qubits; ++q) {
        if (!(used_mask & (1 << q))) {
            result = SparseMatrix::KroneckerProduct(SparseMatrix::Identity(2), result);
        }
    }
    
    return result;
}

std::string QuantumGate::toQASM() const {
    std::ostringstream oss;
    
    if (!parameters_.empty()) {
        oss << name() << "(";
        for (size_t i = 0; i < parameters_.size(); ++i) {
            if (i > 0) oss << ", ";
            oss << parameters_[i];
        }
        oss << ")";
    } else {
        oss << name();
    }
    
    for (size_t i = 0; i < qubits_.size(); ++i) {
        if (i == 0 && parameters_.empty()) oss << " ";
        else if (i == 0) oss << " ";
        else oss << ", ";
        oss << "q[" << qubits_[i] << "]";
    }
    
    oss << ";";
    return oss.str();
}

GateDefinition QuantumGate::toDefinition() const {
    GateDefinition def;
    def.type = type_;
    def.name = name();
    def.qubits = qubits_;
    def.parameters = parameters_;
    return def;
}

QuantumGate QuantumGate::fromDefinition(const GateDefinition& def) {
    return QuantumGate(def.type, def.qubits, def.parameters);
}

} 
