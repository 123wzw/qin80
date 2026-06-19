#include "quantum/qasm_exporter.h"
#include <sstream>
#include <fstream>
#include <regex>
#include <stdexcept>
#include <unordered_map>

namespace quantum {

std::string QASMExporter::toQASM(const QuantumCircuit& circuit, const std::string& version) {
    std::ostringstream oss;
    
    oss << "OPENQASM " << version << ";\n";
    oss << "include \"qelib1.inc\";\n\n";
    oss << "qreg q[" << circuit.num_qubits() << "];\n";
    if (circuit.num_clbits() > 0) {
        oss << "creg c[" << circuit.num_clbits() << "];\n";
    }
    oss << "\n";
    
    for (const auto& gate : circuit.gates()) {
        if (gate->type() == GateType::MEASURE) {
            int clbit = gate->parameters().empty() ? gate->qubits()[0] : static_cast<int>(gate->parameters()[0]);
            oss << "measure q[" << gate->qubits()[0] << "] -> c[" << clbit << "];\n";
        } else if (gate->type() == GateType::BARRIER) {
            oss << "barrier ";
            for (size_t i = 0; i < gate->qubits().size(); ++i) {
                if (i > 0) oss << ", ";
                oss << "q[" << gate->qubits()[i] << "]";
            }
            oss << ";\n";
        } else if (gate->type() == GateType::TOFFOLI) {
            oss << "ccx q[" << gate->qubits()[0] << "], q[" << gate->qubits()[1] 
                << "], q[" << gate->qubits()[2] << "];\n";
        } else if (gate->type() == GateType::SUB_CIRCUIT) {
            GateDefinition def = gate->toDefinition();
            oss << "// subcircuit: " << def.sub_circuit_name << "\n";
        } else {
            oss << gate->toQASM() << "\n";
        }
    }
    
    return oss.str();
}

std::string QASMExporter::toQiskit(const QuantumCircuit& circuit) {
    std::ostringstream oss;
    
    oss << "from qiskit import QuantumCircuit\n\n";
    oss << "qc = QuantumCircuit(" << circuit.num_qubits();
    if (circuit.num_clbits() > 0) {
        oss << ", " << circuit.num_clbits();
    }
    oss << ")\n\n";
    
    for (const auto& gate : circuit.gates()) {
        if (gate->type() == GateType::MEASURE) {
            int clbit = gate->parameters().empty() ? gate->qubits()[0] : static_cast<int>(gate->parameters()[0]);
            oss << "qc.measure(" << gate->qubits()[0] << ", " << clbit << ")\n";
        } else if (gate->type() == GateType::BARRIER) {
            oss << "qc.barrier([";
            for (size_t i = 0; i < gate->qubits().size(); ++i) {
                if (i > 0) oss << ", ";
                oss << gate->qubits()[i];
            }
            oss << "])\n";
        } else if (gate->type() == GateType::TOFFOLI) {
            oss << "qc.ccx(" << gate->qubits()[0] << ", " << gate->qubits()[1] 
                << ", " << gate->qubits()[2] << ")\n";
        } else if (gate->type() == GateType::SUB_CIRCUIT) {
            GateDefinition def = gate->toDefinition();
            oss << "# subcircuit: " << def.sub_circuit_name << "\n";
        } else {
            const auto& params = gate->parameters();
            oss << "qc." << gate->name() << "(";
            for (size_t i = 0; i < params.size(); ++i) {
                if (i > 0) oss << ", ";
                oss << params[i];
            }
            if (!params.empty()) oss << ", ";
            for (size_t i = 0; i < gate->qubits().size(); ++i) {
                if (i > 0) oss << ", ";
                oss << gate->qubits()[i];
            }
            oss << ")\n";
        }
    }
    
    return oss.str();
}

std::unique_ptr<QuantumCircuit> QASMExporter::fromQASM(const std::string& qasm_code) {
    std::unordered_map<std::string, int> qregs;
    std::unordered_map<std::string, int> cregs;
    int total_qubits = 0;
    
    std::istringstream stream(qasm_code);
    std::string line;
    
    std::vector<std::pair<std::string, std::vector<std::string>>> gate_ops;
    
    while (std::getline(stream, line)) {
        size_t comment = line.find("//");
        if (comment != std::string::npos) line = line.substr(0, comment);
        while (!line.empty() && (line.back() == ' ' || line.back() == '\t' || line.back() == ';')) {
            line.pop_back();
        }
        if (line.empty()) continue;
        
        std::istringstream line_stream(line);
        std::string token;
        line_stream >> token;
        
        if (token == "qreg") {
            std::string rest;
            std::getline(line_stream, rest);
            std::smatch m;
            if (std::regex_search(rest, m, std::regex(R"((\w+)\s*\[\s*(\d+)\s*\])"))) {
                int n = std::stoi(m[2]);
                qregs[m[1]] = total_qubits;
                total_qubits += n;
            }
        } else if (token == "creg") {
            std::string rest;
            std::getline(line_stream, rest);
            std::smatch m;
            if (std::regex_search(rest, m, std::regex(R"((\w+)\s*\[\s*(\d+)\s*\])"))) {
                cregs[m[1]] = std::stoi(m[2]);
            }
        } else if (token == "OPENQASM" || token == "include") {
            continue;
        } else if (token == "measure") {
            std::string rest;
            std::getline(line_stream, rest);
            std::smatch m;
            if (std::regex_search(rest, m, std::regex(R"((\w+)\s*\[\s*(\d+)\s*\]\s*->\s*(\w+)\s*\[\s*(\d+)\s*\])"))) {
                std::vector<std::string> args = {m[1], m[2], m[3], m[4]};
                gate_ops.emplace_back("measure", args);
            }
        } else if (token == "barrier") {
            std::string rest;
            std::getline(line_stream, rest);
            std::vector<std::string> args;
            std::smatch m;
            std::string::const_iterator search_start(rest.cbegin());
            while (std::regex_search(search_start, rest.cend(), m, std::regex(R"((\w+)\s*\[\s*(\d+)\s*\])"))) {
                args.push_back(m[1]);
                args.push_back(m[2]);
                search_start = m.suffix().first;
            }
            gate_ops.emplace_back("barrier", args);
        } else {
            std::string gate_name = token;
            std::vector<double> params;
            std::vector<std::string> qubits;
            
            std::string rest;
            std::getline(line_stream, rest);
            
            size_t paren_open = rest.find('(');
            size_t paren_close = rest.find(')');
            if (paren_open != std::string::npos && paren_close != std::string::npos) {
                std::string param_str = rest.substr(paren_open + 1, paren_close - paren_open - 1);
                std::istringstream ps(param_str);
                std::string p;
                while (std::getline(ps, p, ',')) {
                    try {
                        params.push_back(std::stod(p));
                    } catch (...) {}
                }
                rest = rest.substr(paren_close + 1);
            }
            
            std::smatch m;
            std::string::const_iterator search_start(rest.cbegin());
            while (std::regex_search(search_start, rest.cend(), m, std::regex(R"((\w+)\s*\[\s*(\d+)\s*\])"))) {
                qubits.push_back(m[1]);
                qubits.push_back(m[2]);
                search_start = m.suffix().first;
            }
            
            std::vector<std::string> args;
            for (auto p : params) args.push_back(std::to_string(p));
            args.insert(args.end(), qubits.begin(), qubits.end());
            gate_ops.emplace_back(gate_name, args);
        }
    }
    
    if (total_qubits == 0) {
        throw std::runtime_error("No quantum registers defined in QASM");
    }
    
    int total_clbits = 0;
    for (const auto& [_, n] : cregs) total_clbits += n;
    
    auto circuit = std::make_unique<QuantumCircuit>(total_qubits, total_clbits);
    
    for (const auto& [op_name, args] : gate_ops) {
        if (op_name == "measure") {
            if (args.size() >= 4) {
                int q_offset = qregs.count(args[0]) ? qregs[args[0]] : 0;
                int qubit = q_offset + std::stoi(args[1]);
                int c_offset = 0;
                int clbit = c_offset + std::stoi(args[3]);
                circuit->measure(qubit, clbit);
            }
        } else if (op_name == "barrier") {
            std::vector<QubitIndex> qubits;
            for (size_t i = 0; i + 1 < args.size(); i += 2) {
                int q_offset = qregs.count(args[i]) ? qregs[args[i]] : 0;
                qubits.push_back(q_offset + std::stoi(args[i + 1]));
            }
            circuit->barrier(qubits);
        } else {
            std::vector<double> params;
            size_t qubit_start = 0;
            
            if (args.size() >= 2 && !qregs.count(args[0])) {
                for (qubit_start = 0; qubit_start < args.size(); ++qubit_start) {
                    try {
                        params.push_back(std::stod(args[qubit_start]));
                    } catch (...) {
                        break;
                    }
                }
            }
            
            std::vector<QubitIndex> qubits;
            for (size_t i = qubit_start; i + 1 < args.size(); i += 2) {
                int q_offset = qregs.count(args[i]) ? qregs[args[i]] : 0;
                qubits.push_back(q_offset + std::stoi(args[i + 1]));
            }
            
            std::unordered_map<std::string, GateType> gate_map = {
                {"h", GateType::H}, {"x", GateType::X}, {"y", GateType::Y}, {"z", GateType::Z},
                {"s", GateType::S}, {"t", GateType::T}, {"sdg", GateType::SDG}, {"tdg", GateType::TDG},
                {"rx", GateType::RX}, {"ry", GateType::RY}, {"rz", GateType::RZ}, {"u", GateType::U},
                {"cx", GateType::CNOT}, {"cnot", GateType::CNOT},
                {"swap", GateType::SWAP}, {"ccx", GateType::TOFFOLI}, {"toffoli", GateType::TOFFOLI}
            };
            
            auto it = gate_map.find(op_name);
            if (it != gate_map.end()) {
                circuit->addGate(QuantumGate::Create(it->second, qubits, params));
            }
        }
    }
    
    return circuit;
}

std::unique_ptr<QuantumCircuit> QASMExporter::fromQASMFile(const std::string& filepath) {
    std::ifstream file(filepath);
    if (!file.is_open()) {
        throw std::runtime_error("Cannot open file: " + filepath);
    }
    std::stringstream buffer;
    buffer << file.rdbuf();
    return fromQASM(buffer.str());
}

} 
