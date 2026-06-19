cmake_minimum_required(VERSION 3.18)
project(QuantumSimulator VERSION 1.0.0 LANGUAGES CXX CUDA)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

option(USE_CUDA "Enable CUDA GPU acceleration" ON)
option(BUILD_TESTS "Build tests" OFF)
option(BUILD_SHARED_LIBS "Build shared libraries" ON)

find_package(Threads REQUIRED)

if(USE_CUDA)
    enable_language(CUDA)
    find_package(CUDA REQUIRED)
    set(CMAKE_CUDA_STANDARD 17)
    add_compile_definitions(USE_CUDA)
endif()

include_directories(${CMAKE_SOURCE_DIR}/include)

set(CORE_SOURCES
    src/quantum_state.cpp
    src/quantum_gate.cpp
    src/quantum_circuit.cpp
    src/sparse_matrix.cpp
    src/qasm_exporter.cpp
)

set(CORE_HEADERS
    include/quantum/quantum_state.h
    include/quantum/quantum_gate.h
    include/quantum/quantum_circuit.h
    include/quantum/sparse_matrix.h
    include/quantum/qasm_exporter.h
    include/quantum/api.h
    include/quantum/types.h
)

if(USE_CUDA)
    list(APPEND CORE_SOURCES src/cuda_quantum_state.cu)
    list(APPEND CORE_HEADERS include/quantum/cuda_quantum_state.h)
endif()

add_library(quantum_sim ${CORE_SOURCES} ${CORE_HEADERS})
target_link_libraries(quantum_sim PUBLIC Threads::Threads)

if(USE_CUDA)
    target_include_directories(quantum_sim PUBLIC ${CUDA_INCLUDE_DIRS})
    target_link_libraries(quantum_sim PUBLIC ${CUDA_LIBRARIES})
    set_target_properties(quantum_sim PROPERTIES CUDA_SEPARABLE_COMPILATION ON)
endif()

add_library(quantum_sim_shared SHARED src/api.cpp)
target_link_libraries(quantum_sim_shared PUBLIC quantum_sim)
set_target_properties(quantum_sim_shared PROPERTIES OUTPUT_NAME "quantumsim")

install(TARGETS quantum_sim quantum_sim_shared
    LIBRARY DESTINATION lib
    ARCHIVE DESTINATION lib
    RUNTIME DESTINATION bin
)

install(DIRECTORY include/ DESTINATION include)

if(BUILD_TESTS)
    enable_testing()
    add_subdirectory(tests)
endif()
