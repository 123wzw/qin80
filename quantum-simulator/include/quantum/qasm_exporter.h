#pragma once

#include "types.h"
#include "quantum_circuit.h"
#include <string>
#include <memory>

namespace quantum {

class QASMExporter {
public:
    static std::string toQASM(const QuantumCircuit& circuit, const std::string& version = "2.0");
    static std::string toQiskit(const QuantumCircuit& circuit);
    
    static std::unique_ptr<QuantumCircuit> fromQASM(const std::string& qasm_code);
    static std::unique_ptr<QuantumCircuit> fromQASMFile(const std::string& filepath);
};

} 
