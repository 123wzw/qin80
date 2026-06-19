#pragma once

#include "quantum_state.h"

#ifdef USE_CUDA
#include <cuda_runtime.h>
#endif

namespace quantum {

#ifdef USE_CUDA

class CUDAQuantumState : public QuantumState {
public:
    explicit CUDAQuantumState(int num_qubits);
    ~CUDAQuantumState() override;
    
    void initialize() override;
    void reset() override;
    
    void applyGate(const SparseMatrix& gate_matrix, const std::vector<QubitIndex>& qubits) override;
    
    void applySingleQubitGateGPU(const ComplexValue* gate_matrix_2x2, QubitIndex qubit);
    void applyTwoQubitGateGPU(const ComplexValue* gate_matrix_4x4, QubitIndex control, QubitIndex target);
    
    void copyToHost();
    void copyToDevice();
    void syncHostToDevice();
    
    const std::vector<ComplexValue>& state_vector() const;
    
    bool isGpuAvailable() const { return gpu_available_; }
    void fallbackToCpu() { gpu_available_ = false; }
    
private:
    void* device_state_;
    size_t state_bytes_;
    mutable std::vector<ComplexValue> host_cache_;
    mutable bool host_cache_dirty_;
    bool gpu_available_;
    
    bool allocateDeviceMemory();
    void freeDeviceMemory();
    void ensureHostStateValid();
};

#endif

} 
