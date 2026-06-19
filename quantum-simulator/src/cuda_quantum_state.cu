#include "quantum/cuda_quantum_state.h"

#ifdef USE_CUDA

#include <stdexcept>
#include <iostream>
#include <cmath>
#include <cuda_runtime.h>
#include <cuComplex.h>

namespace quantum {

static bool checkCudaErrorSoft(cudaError_t err, const char* msg) {
    if (err != cudaSuccess) {
        std::cerr << "[CUDA WARNING] " << msg << ": " << cudaGetErrorString(err) << std::endl;
        return false;
    }
    return true;
}

static void checkCudaError(cudaError_t err, const char* msg) {
    if (err != cudaSuccess) {
        throw std::runtime_error(std::string("[CUDA ERROR] ") + msg + ": " + cudaGetErrorString(err));
    }
}

__global__ void applySingleQubitGateKernel(
    cuDoubleComplex* state,
    int num_qubits,
    int target_qubit,
    cuDoubleComplex m00, cuDoubleComplex m01,
    cuDoubleComplex m10, cuDoubleComplex m11
) {
    uint64_t idx = blockIdx.x * blockDim.x + threadIdx.x;
    uint64_t state_size = 1ULL << num_qubits;

    if (idx >= state_size) return;

    int bit_position = num_qubits - 1 - target_qubit;
    uint64_t mask = 1ULL << bit_position;
    uint64_t other_mask = ~mask;

    int bit = (idx & mask) ? 1 : 0;
    uint64_t base = idx & other_mask;

    uint64_t idx0 = base | (0ULL << bit_position);
    uint64_t idx1 = base | (1ULL << bit_position);

    cuDoubleComplex v0 = state[idx0];
    cuDoubleComplex v1 = state[idx1];

    cuDoubleComplex result;

    if (bit == 0) {
        result.x = m00.x * v0.x - m00.y * v0.y + m01.x * v1.x - m01.y * v1.y;
        result.y = m00.x * v0.y + m00.y * v0.x + m01.x * v1.y + m01.y * v1.x;
    } else {
        result.x = m10.x * v0.x - m10.y * v0.y + m11.x * v1.x - m11.y * v1.y;
        result.y = m10.x * v0.y + m10.y * v0.x + m11.x * v1.y + m11.y * v1.x;
    }

    state[idx] = result;
}

__global__ void applyTwoQubitGateKernel(
    cuDoubleComplex* state,
    int num_qubits,
    int q1, int q2,
    cuDoubleComplex* matrix_4x4
) {
    uint64_t idx = blockIdx.x * blockDim.x + threadIdx.x;
    uint64_t state_size = 1ULL << num_qubits;

    if (idx >= state_size) return;

    int bp1 = num_qubits - 1 - q1;
    int bp2 = num_qubits - 1 - q2;

    uint64_t mask1 = 1ULL << bp1;
    uint64_t mask2 = 1ULL << bp2;
    uint64_t other_mask = ~(mask1 | mask2);

    int b1 = (idx & mask1) ? 1 : 0;
    int b2 = (idx & mask2) ? 1 : 0;

    int row;
    if (q1 < q2) {
        row = b1 * 2 + b2;
    } else {
        row = b2 * 2 + b1;
    }

    uint64_t base = idx & other_mask;

    cuDoubleComplex sum = make_cuDoubleComplex(0.0, 0.0);

    for (int b0 = 0; b0 < 2; ++b0) {
        for (int b1_val = 0; b1_val < 2; ++b1_val) {
            int col = b0 * 2 + b1_val;
            uint64_t j = base;

            if (q1 < q2) {
                j |= (static_cast<uint64_t>(b0) << bp1);
                j |= (static_cast<uint64_t>(b1_val) << bp2);
            } else {
                j |= (static_cast<uint64_t>(b1_val) << bp1);
                j |= (static_cast<uint64_t>(b0) << bp2);
            }

            cuDoubleComplex m = matrix_4x4[row * 4 + col];
            cuDoubleComplex v = state[j];

            sum.x += m.x * v.x - m.y * v.y;
            sum.y += m.x * v.y + m.y * v.x;
        }
    }

    state[idx] = sum;
}

__global__ void initializeStateKernel(cuDoubleComplex* state, uint64_t size) {
    uint64_t idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (idx >= size) return;
    state[idx] = make_cuDoubleComplex(idx == 0 ? 1.0 : 0.0, 0.0);
}

CUDAQuantumState::CUDAQuantumState(int num_qubits)
    : QuantumState(num_qubits),
      device_state_(nullptr),
      state_bytes_(0),
      host_cache_dirty_(false),
      gpu_available_(false)
{
    QuantumState::initialize();

    size_t free_mem = 0, total_mem = 0;
    cudaError_t mem_err = cudaMemGetInfo(&free_mem, &total_mem);
    size_t required = (size_t)size_ * sizeof(cuDoubleComplex);

    std::cout << "[CUDA] Allocating for " << num_qubits << " qubits: "
              << (required / (1024 * 1024)) << " MB required, "
              << (mem_err == cudaSuccess ? (free_mem / (1024 * 1024)) : 0) << " MB free" << std::endl;

    if (mem_err != cudaSuccess) {
        std::cerr << "[CUDA] Cannot query GPU memory, falling back to CPU" << std::endl;
        gpu_available_ = false;
        return;
    }

    if (required > free_mem) {
        std::cerr << "[CUDA] Insufficient GPU memory: need " << (required / (1024 * 1024))
                  << " MB but only " << (free_mem / (1024 * 1024))
                  << " MB available. Falling back to CPU simulation." << std::endl;
        gpu_available_ = false;
        return;
    }

    if (!allocateDeviceMemory()) {
        std::cerr << "[CUDA] Memory allocation failed, falling back to CPU" << std::endl;
        gpu_available_ = false;
        freeDeviceMemory();
        return;
    }

    gpu_available_ = true;
    syncHostToDevice();
}

CUDAQuantumState::~CUDAQuantumState() {
    freeDeviceMemory();
}

bool CUDAQuantumState::allocateDeviceMemory() {
    state_bytes_ = size_ * sizeof(cuDoubleComplex);
    cudaError_t err = cudaMalloc(&device_state_, state_bytes_);
    if (!checkCudaErrorSoft(err, "cudaMalloc quantum state")) {
        device_state_ = nullptr;
        return false;
    }

    const int block_size = 256;
    uint64_t num_blocks = (size_ + block_size - 1) / block_size;
    initializeStateKernel<<<num_blocks, block_size>>>(
        static_cast<cuDoubleComplex*>(device_state_), size_
    );
    err = cudaGetLastError();
    if (!checkCudaErrorSoft(err, "initialize state kernel launch")) {
        freeDeviceMemory();
        return false;
    }
    err = cudaDeviceSynchronize();
    if (!checkCudaErrorSoft(err, "initialize state kernel sync")) {
        freeDeviceMemory();
        return false;
    }

    return true;
}

void CUDAQuantumState::freeDeviceMemory() {
    if (device_state_) {
        cudaFree(device_state_);
        device_state_ = nullptr;
    }
}

void CUDAQuantumState::ensureHostStateValid() {
    for (Index i = 0; i < size_; ++i) {
        if (std::isnan(state_[i].real) || std::isnan(state_[i].imag) ||
            std::isinf(state_[i].real) || std::isinf(state_[i].imag)) {
            std::cerr << "[CUDA] Host state corrupted at index " << i
                      << ", reinitializing to |0...0>" << std::endl;
            QuantumState::initialize();
            break;
        }
    }
    double n = QuantumState::norm();
    if (n < 1e-15 || std::isnan(n)) {
        std::cerr << "[CUDA] Host state has zero/nan norm, reinitializing" << std::endl;
        QuantumState::initialize();
    }
}

void CUDAQuantumState::initialize() {
    QuantumState::initialize();
    host_cache_dirty_ = true;

    if (!gpu_available_ || !device_state_) return;

    const int block_size = 256;
    uint64_t num_blocks = (size_ + block_size - 1) / block_size;
    initializeStateKernel<<<num_blocks, block_size>>>(
        static_cast<cuDoubleComplex*>(device_state_), size_
    );
    if (!checkCudaErrorSoft(cudaGetLastError(), "initializeStateKernel")) {
        std::cerr << "[CUDA] initialize kernel failed, switching to CPU mode" << std::endl;
        gpu_available_ = false;
        freeDeviceMemory();
    }
    checkCudaErrorSoft(cudaDeviceSynchronize(), "initialize sync");
    host_cache_.clear();
}

void CUDAQuantumState::reset() {
    initialize();
}

void CUDAQuantumState::syncHostToDevice() {
    if (!gpu_available_ || !device_state_) return;
    ensureHostStateValid();

    cudaError_t err = cudaMemcpy(device_state_, state_.data(), state_bytes_, cudaMemcpyHostToDevice);
    if (!checkCudaErrorSoft(err, "cudaMemcpy H->D")) {
        std::cerr << "[CUDA] Host->Device copy failed, switching to CPU mode" << std::endl;
        gpu_available_ = false;
        freeDeviceMemory();
        return;
    }
    host_cache_dirty_ = true;
}

void CUDAQuantumState::copyToHost() {
    if (!gpu_available_ || !device_state_) {
        host_cache_ = state_;
        host_cache_dirty_ = false;
        return;
    }

    host_cache_.resize(size_);
    cudaError_t err = cudaMemcpy(host_cache_.data(), device_state_, state_bytes_, cudaMemcpyDeviceToHost);
    if (!checkCudaErrorSoft(err, "cudaMemcpy D->H")) {
        std::cerr << "[CUDA] Device->Host copy failed, using host state as fallback" << std::endl;
        ensureHostStateValid();
        host_cache_ = state_;
        host_cache_dirty_ = false;
        return;
    }
    state_ = host_cache_;
    ensureHostStateValid();
    host_cache_ = state_;
    host_cache_dirty_ = false;
}

void CUDAQuantumState::copyToDevice() {
    syncHostToDevice();
}

const std::vector<ComplexValue>& CUDAQuantumState::state_vector() const {
    if (host_cache_dirty_ || host_cache_.empty()) {
        const_cast<CUDAQuantumState*>(this)->copyToHost();
    }
    ensureHostStateValid();
    return QuantumState::state_vector();
}

void CUDAQuantumState::applySingleQubitGateGPU(const ComplexValue* gate_matrix_2x2, QubitIndex qubit) {
    if (!gpu_available_ || !device_state_) {
        ensureHostStateValid();
        return;
    }

    cuDoubleComplex m00 = make_cuDoubleComplex(gate_matrix_2x2[0].real, gate_matrix_2x2[0].imag);
    cuDoubleComplex m01 = make_cuDoubleComplex(gate_matrix_2x2[1].real, gate_matrix_2x2[1].imag);
    cuDoubleComplex m10 = make_cuDoubleComplex(gate_matrix_2x2[2].real, gate_matrix_2x2[2].imag);
    cuDoubleComplex m11 = make_cuDoubleComplex(gate_matrix_2x2[3].real, gate_matrix_2x2[3].imag);

    const int block_size = 256;
    uint64_t num_blocks = (size_ + block_size - 1) / block_size;

    applySingleQubitGateKernel<<<num_blocks, block_size>>>(
        static_cast<cuDoubleComplex*>(device_state_),
        num_qubits_, qubit,
        m00, m01, m10, m11
    );

    cudaError_t launch_err = cudaGetLastError();
    cudaError_t sync_err = cudaDeviceSynchronize();

    if (launch_err != cudaSuccess || sync_err != cudaSuccess) {
        std::cerr << "[CUDA] Single-qubit gate kernel failed: "
                  << (launch_err != cudaSuccess ? cudaGetErrorString(launch_err) : cudaGetErrorString(sync_err))
                  << ". Falling back to CPU computation." << std::endl;
        ensureHostStateValid();
        SparseMatrix mat = SparseMatrix::Identity(2);
        mat.set(0, 0, gate_matrix_2x2[0]);
        mat.set(0, 1, gate_matrix_2x2[1]);
        mat.set(1, 0, gate_matrix_2x2[2]);
        mat.set(1, 1, gate_matrix_2x2[3]);
        QuantumState::applySingleQubitGate(mat, qubit);
        gpu_available_ = false;
        freeDeviceMemory();
        host_cache_dirty_ = true;
        return;
    }

    host_cache_dirty_ = true;
}

void CUDAQuantumState::applyTwoQubitGateGPU(const ComplexValue* gate_matrix_4x4, QubitIndex control, QubitIndex target) {
    if (!gpu_available_ || !device_state_) {
        ensureHostStateValid();
        return;
    }

    cuDoubleComplex* d_matrix = nullptr;
    cudaError_t alloc_err = cudaMalloc(&d_matrix, 16 * sizeof(cuDoubleComplex));
    if (!checkCudaErrorSoft(alloc_err, "cudaMalloc gate matrix")) {
        std::cerr << "[CUDA] Gate matrix allocation failed, falling back to CPU" << std::endl;
        ensureHostStateValid();
        SparseMatrix mat(4, 4);
        for (int r = 0; r < 4; ++r)
            for (int c = 0; c < 4; ++c)
                mat.set(r, c, gate_matrix_4x4[r * 4 + c]);
        QuantumState::applyTwoQubitGate(mat, control, target);
        gpu_available_ = false;
        freeDeviceMemory();
        host_cache_dirty_ = true;
        return;
    }

    cuDoubleComplex h_matrix[16];
    for (int i = 0; i < 16; ++i) {
        h_matrix[i] = make_cuDoubleComplex(gate_matrix_4x4[i].real, gate_matrix_4x4[i].imag);
    }
    checkCudaErrorSoft(cudaMemcpy(d_matrix, h_matrix, 16 * sizeof(cuDoubleComplex), cudaMemcpyHostToDevice), "Copy gate matrix");

    const int block_size = 256;
    uint64_t num_blocks = (size_ + block_size - 1) / block_size;

    applyTwoQubitGateKernel<<<num_blocks, block_size>>>(
        static_cast<cuDoubleComplex*>(device_state_),
        num_qubits_, control, target, d_matrix
    );

    cudaError_t launch_err = cudaGetLastError();
    cudaError_t sync_err = cudaDeviceSynchronize();
    cudaFree(d_matrix);

    if (launch_err != cudaSuccess || sync_err != cudaSuccess) {
        std::cerr << "[CUDA] Two-qubit gate kernel failed: "
                  << (launch_err != cudaSuccess ? cudaGetErrorString(launch_err) : cudaGetErrorString(sync_err))
                  << ". Falling back to CPU computation." << std::endl;
        ensureHostStateValid();
        SparseMatrix mat(4, 4);
        for (int r = 0; r < 4; ++r)
            for (int c = 0; c < 4; ++c)
                mat.set(r, c, gate_matrix_4x4[r * 4 + c]);
        QuantumState::applyTwoQubitGate(mat, control, target);
        gpu_available_ = false;
        freeDeviceMemory();
        host_cache_dirty_ = true;
        return;
    }

    host_cache_dirty_ = true;
}

void CUDAQuantumState::applyGate(const SparseMatrix& gate_matrix, const std::vector<QubitIndex>& qubits) {
    if (!gpu_available_) {
        ensureHostStateValid();
        QuantumState::applyGate(gate_matrix, qubits);
        host_cache_dirty_ = true;
        return;
    }

    if (qubits.size() == 1) {
        ComplexValue mat2x2[4];
        for (int r = 0; r < 2; ++r) {
            for (int c = 0; c < 2; ++c) {
                mat2x2[r * 2 + c] = gate_matrix.get(r, c);
            }
        }
        applySingleQubitGateGPU(mat2x2, qubits[0]);
        if (!gpu_available_) return;
    } else if (qubits.size() == 2) {
        ComplexValue mat4x4[16];
        for (int r = 0; r < 4; ++r) {
            for (int c = 0; c < 4; ++c) {
                mat4x4[r * 4 + c] = gate_matrix.get(r, c);
            }
        }
        applyTwoQubitGateGPU(mat4x4, qubits[0], qubits[1]);
        if (!gpu_available_) return;
    } else {
        copyToHost();
        ensureHostStateValid();
        QuantumState::applyGate(gate_matrix, qubits);
        copyToDevice();
    }

    if (!gpu_available_) {
        ensureHostStateValid();
    }
}

}

#endif
