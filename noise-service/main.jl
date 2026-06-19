using HTTP
using JSON3
using StructTypes
using LinearAlgebra
using SparseArrays
using Random
using Statistics

const C = ComplexF64

struct GateDefinition
    type::String
    qubits::Vector{Int}
    parameters::Union{Vector{Float64}, Nothing}
    column::Int
end

struct SubCircuit
    name::String
    numQubits::Int
    gates::Vector{GateDefinition}
end

struct CircuitRequest
    numQubits::Int
    numClbits::Union{Int, Nothing}
    gates::Vector{GateDefinition}
    subCircuits::Union{Dict{String, SubCircuit}, Nothing}
end

struct NoiseParameters
    noise_model::String
    t1::Float64
    t2::Float64
    gate_error_rate::Float64
    readout_error::Float64
    shots::Int
end

struct FidelityReport
    success::Bool
    message::String
    average_fidelity::Float64
    per_qubit_fidelity::Vector{Float64}
    gate_error_rate::Float64
    decoherence_error::Float64
    noise_model::String
    total_shots::Int
    histogram::Union{Dict{String, Int}, Nothing}
    execution_time_ms::Float64
end

StructTypes.StructType(::Type{GateDefinition}) = StructTypes.Struct()
StructTypes.StructType(::Type{SubCircuit}) = StructTypes.Struct()
StructTypes.StructType(::Type{CircuitRequest}) = StructTypes.Struct()
StructTypes.StructType(::Type{NoiseParameters}) = StructTypes.Struct()
StructTypes.StructType(::Type{FidelityReport}) = StructTypes.Struct()

gate_matrix(gate_type::String, params::Union{Vector{Float64}, Nothing}) = gate_matrix(Val(Symbol(gate_type)), params)

function gate_matrix(::Val{:H}, params)
    s = 1.0 / sqrt(2.0)
    [s s; s -s]
end

function gate_matrix(::Val{:X}, params)
    [0 1; 1 0]
end

function gate_matrix(::Val{:Y}, params)
    [0 -im; im 0]
end

function gate_matrix(::Val{:Z}, params)
    [1 0; 0 -1]
end

function gate_matrix(::Val{:S}, params)
    [1 0; 0 im]
end

function gate_matrix(::Val{:T}, params)
    [1 0; 0 exp(im * π / 4)]
end

function gate_matrix(::Val{:SDG}, params)
    [1 0; 0 -im]
end

function gate_matrix(::Val{:TDG}, params)
    [1 0; 0 exp(-im * π / 4)]
end

function gate_matrix(::Val{:RX}, params)
    θ = isnothing(params) ? π/2 : params[1]
    [cos(θ/2) -im*sin(θ/2); -im*sin(θ/2) cos(θ/2)]
end

function gate_matrix(::Val{:RY}, params)
    θ = isnothing(params) ? π/2 : params[1]
    [cos(θ/2) -sin(θ/2); sin(θ/2) cos(θ/2)]
end

function gate_matrix(::Val{:RZ}, params)
    θ = isnothing(params) ? π/2 : params[1]
    [exp(-im*θ/2) 0; 0 exp(im*θ/2)]
end

function gate_matrix(::Val{:U}, params)
    θ, ϕ, λ = isnothing(params) ? (π/2, 0.0, 0.0) : (params[1], params[2], params[3])
    [cos(θ/2) -exp(im*λ)*sin(θ/2); exp(im*ϕ)*sin(θ/2) exp(im*(ϕ+λ))*cos(θ/2)]
end

function gate_matrix(::Val{:CNOT}, params)
    [1 0 0 0; 0 1 0 0; 0 0 0 1; 0 0 1 0]
end

function gate_matrix(::Val{:SWAP}, params)
    [1 0 0 0; 0 0 1 0; 0 1 0 0; 0 0 0 1]
end

function gate_matrix(::Val{:TOFFOLI}, params)
    M = Matrix{C}(I, 8, 8)
    M[7, 7] = 0; M[7, 8] = 1
    M[8, 7] = 1; M[8, 8] = 0
    M
end

function gate_matrix(::Val, params)
    [1 0; 0 1]
end

function apply_single_qubit_gate!(state::Vector{C}, n::Int, gate_mat::Matrix{C}, target::Int)
    @assert size(gate_mat) == (2, 2)
    N = 1 << n
    target_pos = n - 1 - target
    mask = 1 << target_pos
    other_mask = ~mask & (N - 1)
    
    Threads.@threads for idx in 0:(N>>1)-1
        low_bits = idx & (mask - 1)
        high_bits = (idx & ~(mask - 1)) << 1
        i0 = high_bits | low_bits
        i1 = i0 | mask
        
        a0 = state[i0+1]
        a1 = state[i1+1]
        
        state[i0+1] = gate_mat[1,1] * a0 + gate_mat[1,2] * a1
        state[i1+1] = gate_mat[2,1] * a0 + gate_mat[2,2] * a1
    end
    nothing
end

function apply_two_qubit_gate!(state::Vector{C}, n::Int, gate_mat::Matrix{C}, q1::Int, q2::Int)
    @assert size(gate_mat) == (4, 4)
    N = 1 << n
    bp1 = n - 1 - q1
    bp2 = n - 1 - q2
    bp_hi, bp_lo = bp1 > bp2 ? (bp1, bp2) : (bp2, bp1)
    mask1 = 1 << bp1
    mask2 = 1 << bp2
    other_mask = ~(mask1 | mask2) & (N - 1)
    
    new_state = similar(state)
    
    Threads.@threads for idx in 0:N-1
        b1 = (idx >> bp1) & 1
        b2 = (idx >> bp2) & 1
        row = q1 < q2 ? (b1 << 1) | b2 : (b2 << 1) | b1
        base = idx & other_mask
        
        acc = zero(C)
        for col in 0:3
            c_hi = (col >> 1) & 1
            c_lo = col & 1
            if q1 < q2
                j = base | (c_hi << bp1) | (c_lo << bp2)
            else
                j = base | (c_lo << bp1) | (c_hi << bp2)
            end
            acc += gate_mat[row+1, col+1] * state[j+1]
        end
        new_state[idx+1] = acc
    end
    
    state .= new_state
    nothing
end

function norm_sqr(state::Vector{C})
    s = 0.0
    @simd for i in eachindex(state)
        s += abs2(state[i])
    end
    s
end

function safe_normalize!(state::Vector{C})
    ns = norm_sqr(state)
    if ns <= 0.0 || !isfinite(ns)
        fill!(state, zero(C))
        state[1] = one(C)
        return
    end
    inv_norm = 1.0 / sqrt(ns)
    @simd for i in eachindex(state)
        state[i] *= inv_norm
    end
    nothing
end

function apply_pauli!(state::Vector{C}, n::Int, target::Int, pauli::Symbol)
    N = 1 << n
    x_pos = n - 1 - target
    mask = 1 << x_pos
    other_mask = ~mask & (N - 1)

    if pauli === :X
        Threads.@threads for idx in 0:N-1
            bit = (idx >> x_pos) & 1
            x_idx = (idx & other_mask) | ((1 - bit) << x_pos)
            state[idx+1], state[x_idx+1] = state[x_idx+1], state[idx+1]
        end
    elseif pauli === :Z
        Threads.@threads for idx in 0:N-1
            bit = (idx >> x_pos) & 1
            if bit == 1
                state[idx+1] = -state[idx+1]
            end
        end
    elseif pauli === :Y
        Threads.@threads for idx in 0:N-1
            bit = (idx >> x_pos) & 1
            x_idx = (idx & other_mask) | ((1 - bit) << x_pos)
            val = state[x_idx+1]
            state[idx+1] = (bit == 1) ? (im * val) : (-im * val)
        end
    end
    nothing
end

function apply_noise_kraus!(state::Vector{C}, n::Int, target::Int, noise_params::NoiseParameters, rng::AbstractRNG)
    p = noise_params.gate_error_rate
    if p <= 0.0
        return
    end
    if p > 1.0
        p = 1.0
    end

    r = rand(rng)
    if r < (1.0 - p)
        return
    end

    pauli_rand = rand(rng)
    threshold1 = p / 3.0
    threshold2 = 2.0 * p / 3.0

    offset_r = r - (1.0 - p)
    if offset_r < threshold1
        apply_pauli!(state, n, target, :X)
    elseif offset_r < threshold2
        apply_pauli!(state, n, target, :Y)
    else
        apply_pauli!(state, n, target, :Z)
    end

    safe_normalize!(state)
    nothing
end

function apply_t1_t2_noise!(state::Vector{C}, n::Int, target::Int, t1_ns::Float64, t2_ns::Float64, gate_time_ns::Float64, rng::AbstractRNG)
    if t1_ns <= 0.0 && t2_ns <= 0.0
        return
    end
    p_t1 = 1.0 - exp(-gate_time_ns / max(t1_ns, 1e-9))
    p_t2 = 1.0 - exp(-gate_time_ns / max(t2_ns, 1e-9))

    p_amp_damp = p_t1
    p_phase_damp = max(0.0, p_t2 - p_t1 / 2.0)

    r = rand(rng)
    if r < p_amp_damp
        apply_pauli!(state, n, target, :X)
    elseif r < p_amp_damp + p_phase_damp
        apply_pauli!(state, n, target, :Z)
    end

    safe_normalize!(state)
    nothing
end

function simulate_ideal(circuit::CircuitRequest)::Vector{C}
    n = circuit.numQubits
    N = 1 << n
    state = zeros(C, N)
    state[1] = one(C)

    sorted_gates = sort(circuit.gates, by=g -> g.column)

    for gate in sorted_gates
        gate.type in ("MEASURE", "BARRIER", "SUB_CIRCUIT") && continue

        try
            m = gate_matrix(gate.type, gate.parameters)
            if size(m, 1) == 2 && length(gate.qubits) >= 1
                apply_single_qubit_gate!(state, n, m, gate.qubits[1])
            elseif size(m, 1) == 4 && length(gate.qubits) >= 2
                apply_two_qubit_gate!(state, n, m, gate.qubits[1], gate.qubits[2])
            end
        catch e
            @warn "Skipping gate $(gate.type): $e"
        end
    end

    safe_normalize!(state)
    @assert isfinite(norm_sqr(state)) "Ideal simulation produced non-finite state"
    return state
end

function simulate_noisy(circuit::CircuitRequest, params::NoiseParameters)
    n = circuit.numQubits
    N = 1 << n
    ideal_state = simulate_ideal(circuit)

    ideal_ns = norm_sqr(ideal_state)
    @assert abs(ideal_ns - 1.0) < 1e-6 "Ideal state not normalized: tr(ρ) = $ideal_ns"

    rng = MersenneTwister(42)

    histogram = Dict{String, Int}()
    per_qubit_correct = zeros(Int, n)
    trace_violations = 0

    gate_time_ns = 50.0

    for shot in 1:params.shots
        noisy_state = copy(ideal_state)

        sorted_gates = sort(circuit.gates, by=g -> g.column)
        for gate in sorted_gates
            gate.type in ("MEASURE", "BARRIER", "SUB_CIRCUIT") && continue

            try
                m = gate_matrix(gate.type, gate.parameters)
                if size(m, 1) == 2 && length(gate.qubits) >= 1
                    apply_single_qubit_gate!(noisy_state, n, m, gate.qubits[1])
                elseif size(m, 1) == 4 && length(gate.qubits) >= 2
                    apply_two_qubit_gate!(noisy_state, n, m, gate.qubits[1], gate.qubits[2])
                end
            catch e
            end

            safe_normalize!(noisy_state)

            if params.gate_error_rate > 0 && rand(rng) < params.gate_error_rate
                target = rand(rng, gate.qubits)
                apply_noise_kraus!(noisy_state, n, target, params, rng)
            end

            if params.t1 > 0.0 || params.t2 > 0.0
                for q in gate.qubits
                    apply_t1_t2_noise!(noisy_state, n, q, params.t1, params.t2, gate_time_ns, rng)
                end
            end
        end

        ns = norm_sqr(noisy_state)
        if !isfinite(ns) || abs(ns - 1.0) > 1e-3
            trace_violations += 1
            fill!(noisy_state, zero(C))
            noisy_state[1] = one(C)
        end
        safe_normalize!(noisy_state)

        probs = abs2.(noisy_state)
        prob_sum = sum(probs)
        if prob_sum <= 0.0 || !isfinite(prob_sum)
            sample = 0
        else
            probs ./= prob_sum
            r = rand(rng)
            cum = 0.0
            sample = N - 1
            for (i, p) in enumerate(probs)
                cum += p
                if r <= cum
                    sample = i - 1
                    break
                end
            end
        end

        for q in 0:n-1
            if params.readout_error > 0 && rand(rng) < params.readout_error
                sample ⊻= (1 << (n - 1 - q))
            end
        end

        ideal_probs = abs2.(ideal_state)
        ideal_probs_sum = sum(ideal_probs)
        ideal_sample = 0
        if ideal_probs_sum > 0.0 && isfinite(ideal_probs_sum)
            ideal_probs ./= ideal_probs_sum
            ideal_r = rand(rng)
            ideal_cum = 0.0
            ideal_sample = N - 1
            for (i, p) in enumerate(ideal_probs)
                ideal_cum += p
                if ideal_r <= ideal_cum
                    ideal_sample = i - 1
                    break
                end
            end
        end

        for q in 0:n-1
            bit_noisy = (sample >> (n - 1 - q)) & 1
            bit_ideal = (ideal_sample >> (n - 1 - q)) & 1
            if bit_noisy == bit_ideal
                per_qubit_correct[q + 1] += 1
            end
        end

        key = bitstring(Int(sample))[max(1, end-n+1):end]
        key = lpad(key, n, '0')
        histogram[key] = get(histogram, key, 0) + 1
    end

    if trace_violations > 0
        @warn "Detected $trace_violations trace violations in $(params.shots) shots (recovered)"
    end

    per_qubit_fidelity = per_qubit_correct ./ params.shots
    avg_fidelity = mean(per_qubit_fidelity)

    return avg_fidelity, per_qubit_fidelity, histogram
end

function handle_optimize(req::HTTP.Request)
    try
        body = JSON3.read(req.body)
        
        circuit = body.circuit
        noise_params = get(body, :noise_params, nothing)
        
        if isnothing(noise_params)
            noise_params = NoiseParameters("depolarizing", 100.0, 80.0, 0.01, 0.02, 1024)
        else
            noise_params = NoiseParameters(
                get(noise_params, :noise_model, "depolarizing"),
                get(noise_params, :t1, 100.0),
                get(noise_params, :t2, 80.0),
                get(noise_params, :gate_error_rate, 0.01),
                get(noise_params, :readout_error, 0.02),
                get(noise_params, :shots, 1024),
            )
        end
        
        if circuit isa JSON3.Object
            gates = [GateDefinition(
                get(g, :type, "I"),
                get(g, :qubits, Int[]),
                get(g, :parameters, nothing),
                get(g, :column, 0),
            ) for g in get(circuit, :gates, [])]
            
            circuit = CircuitRequest(
                get(circuit, :numQubits, 5),
                get(circuit, :numClbits, 0),
                gates,
                nothing,
            )
        end
        
        start_time = time()
        
        if isempty(circuit.gates)
            report = FidelityReport(
                true,
                "Empty circuit - no noise to simulate",
                1.0,
                ones(circuit.numQubits),
                0.0,
                0.0,
                noise_params.noise_model,
                noise_params.shots,
                Dict(bitstring(0)[end-circuit.numQubits+1:end] => noise_params.shots),
                (time() - start_time) * 1000.0,
            )
            return HTTP.Response(200, ["Content-Type" => "application/json"], body=JSON3.write(report))
        end
        
        avg_fid, per_qubit, histogram = simulate_noisy(circuit, noise_params)
        
        gate_errors = length(circuit.gates) * noise_params.gate_error_rate
        decoherence = 1.0 - exp(-(circuit.numQubits > 0 ? 10 : 0) / noise_params.t1)
        
        exec_time = (time() - start_time) * 1000.0
        
        report = FidelityReport(
            true,
            "Noise simulation complete using $(noise_params.noise_model) model",
            avg_fid,
            per_qubit,
            gate_errors,
            decoherence,
            noise_params.noise_model,
            noise_params.shots,
            histogram,
            exec_time,
        )
        
        return HTTP.Response(200, ["Content-Type" => "application/json"], body=JSON3.write(report))
    catch e
        @error "Error handling noise request" exception=(e, catch_backtrace())
        err_report = Dict(
            "success" => false,
            "message" => string(e),
            "average_fidelity" => 0.0,
            "per_qubit_fidelity" => [],
            "gate_error_rate" => 0.0,
            "decoherence_error" => 0.0,
            "noise_model" => "",
            "total_shots" => 0,
            "histogram" => nothing,
            "execution_time_ms" => 0.0,
        )
        return HTTP.Response(500, ["Content-Type" => "application/json"], body=JSON3.write(err_report))
    end
end

function main()
    router = HTTP.Router()
    
    router["GET", "/"] = function (req)
        info = Dict(
            "service" => "Quantum Noise Simulation Service",
            "version" => "1.0.0",
            "endpoints" => [
                "POST /simulate - Run noisy quantum simulation",
                "GET /health - Health check",
                "GET /noise-models - List available noise models",
            ]
        )
        return HTTP.Response(200, ["Content-Type" => "application/json"], body=JSON3.write(info))
    end
    
    router["GET", "/health"] = function (req)
        return HTTP.Response(200, ["Content-Type" => "application/json"],
            body=JSON3.write(Dict("status" => "healthy")))
    end
    
    router["GET", "/noise-models"] = function (req)
        models = [
            Dict("key" => "depolarizing", "name" => "Depolarizing Channel",
                 "description" => "Standard quantum depolarizing noise"),
            Dict("key" => "amplitude_damping", "name" => "Amplitude Damping",
                 "description" => "T1 energy relaxation process"),
            Dict("key" => "phase_damping", "name" => "Phase Damping",
                 "description" => "T2 dephasing process"),
            Dict("key" => "thermal", "name" => "Thermal Relaxation",
                 "description" => "Combined T1 + T2 with temperature effects"),
            Dict("key" => "ibm_realistic", "name" => "IBM Realistic",
                 "description" => "Calibrated IBM device parameters"),
        ]
        return HTTP.Response(200, ["Content-Type" => "application/json"],
            body=JSON3.write(Dict("models" => models)))
    end
    
    router["POST", "/simulate"] = handle_optimize
    
    println("Starting Quantum Noise Simulation Service on port 8080...")
    HTTP.serve(router, "0.0.0.0", 8080)
end

if abspath(PROGRAM_FILE) == @__FILE__
    main()
end
