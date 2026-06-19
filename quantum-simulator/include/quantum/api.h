#pragma once

#include "types.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct QSim_State QSim_State;
typedef struct QSim_Circuit QSim_Circuit;

typedef struct {
    int num_qubits;
    int success;
    char error_message[256];
} QSim_InitResult;

typedef struct {
    double real;
    double imag;
} QSim_Complex;

typedef struct {
    uint64_t basis_state;
    double probability;
} QSim_Probability;

typedef struct {
    QSim_Complex* state_vector;
    uint64_t state_size;
    QSim_Probability* probabilities;
    int num_probabilities;
    double execution_time_ms;
    int memory_usage_mb;
    int used_gpu;
    int success;
    char error_message[256];
} QSim_SimulationResult;

QSim_State* qsim_state_create(int num_qubits, int use_gpu);
void qsim_state_destroy(QSim_State* state);

int qsim_state_apply_gate(QSim_State* state, const char* gate_name, 
                          const int* qubits, int num_qubits,
                          const double* params, int num_params);

int qsim_state_measure(QSim_State* state, int qubit);
int* qsim_state_measure_all(QSim_State* state);

QSim_SimulationResult qsim_state_get_result(QSim_State* state);
void qsim_free_simulation_result(QSim_SimulationResult* result);

QSim_Circuit* qsim_circuit_create(int num_qubits, int num_clbits);
void qsim_circuit_destroy(QSim_Circuit* circuit);

int qsim_circuit_add_gate(QSim_Circuit* circuit, const char* gate_name,
                          const int* qubits, int num_qubits,
                          const double* params, int num_params);

QSim_SimulationResult qsim_circuit_simulate(QSim_Circuit* circuit, int shots, int use_gpu);

char* qsim_circuit_to_qasm(QSim_Circuit* circuit);
QSim_Circuit* qsim_circuit_from_qasm(const char* qasm_code);

char* qsim_circuit_to_qiskit(QSim_Circuit* circuit);
void qsim_free_string(char* str);

int qsim_circuit_add_subcircuit(QSim_Circuit* circuit, const char* name, int num_qubits);
int qsim_circuit_apply_subcircuit(QSim_Circuit* circuit, const char* name, 
                                  const int* qubits, int num_qubits);

#ifdef __cplusplus
}
#endif
