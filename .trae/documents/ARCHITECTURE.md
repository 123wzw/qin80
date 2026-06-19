# 量子电路设计与模拟系统 - 技术架构文档

## 1. 架构设计

```mermaid
graph TD
    A["React 前端 (TypeScript)"] -->|"HTTP/WebSocket"| B["Python 优化服务 (FastAPI)"]
    A -->|"HTTP/WebSocket"| C["Julia 噪声服务 (HTTP.jl)"]
    A -->|"WebAssembly"| D["C++ 量子模拟器 (WASM)"]
    B -->|"ZX-calculus"| E["PyZX / pyzx"]
    C -->|"噪声模型"| F["QuantumOptics.jl"]
    D -->|"CUDA (可选)"| G["GPU 加速"]
```

## 2. 技术说明
- **前端**：React@18 + TypeScript + Vite + TailwindCSS@3
- **3D/WebGL 渲染**：@react-three/fiber + @react-three/drei (three.js)
- **状态管理**：Zustand (轻量级状态管理)
- **拖拽系统**：react-dnd + @dnd-kit/core
- **图表可视化**：@visx/shape + d3 (概率分布直方图)
- **后端服务**：
  - Python: FastAPI + pyzx (ZX-calculus 电路优化)
  - Julia: HTTP.jl + QuantumOptics.jl (噪声模拟)
- **C++ 模拟器**：CMake 构建，可选 WASM 编译 (Emscripten)
- **代码编辑器**：@monaco-editor/react (QASM/Qiskit 代码编辑)

## 3. 路由定义
| 路由 | 用途 |
|------|------|
| / | 电路设计主界面 |
| /results | 模拟结果详情 |
| /code | 代码编辑器（QASM/Qiskit） |
| /topology | 设备拓扑配置 |
| /optimizer | 电路优化面板 |
| /noise | 噪声模拟面板 |

## 4. 数据模型

### 4.1 核心类型定义

```typescript
// 量子门类型
type GateType = 'H' | 'X' | 'Y' | 'Z' | 'S' | 'T' | 'SDG' | 'TDG' 
  | 'RX' | 'RY' | 'RZ' | 'U' | 'CNOT' | 'SWAP' | 'TOFFOLI' | 'MEASURE' | 'BARRIER';

interface QuantumGate {
  id: string;
  type: GateType;
  qubits: number[];
  parameters?: number[];
  position: { x: number; y: number };
  subCircuitName?: string;
}

interface SubCircuit {
  name: string;
  numQubits: number;
  gates: QuantumGate[];
}

interface QuantumCircuit {
  id: string;
  name: string;
  numQubits: number;
  numClbits: number;
  gates: QuantumGate[];
  subCircuits: Record<string, SubCircuit>;
}

interface SimulationResult {
  stateVector: { real: number; imag: number }[];
  probabilities: { basisState: number; probability: number }[];
  executionTimeMs: number;
  memoryUsageMb: number;
  usedGpu: boolean;
}

interface DeviceTopology {
  name: string;
  numQubits: number;
  edges: [number, number][];
  qubitNames: string[];
  gateErrors: Record<string, number>;
  t1Times: Record<number, number>;
  t2Times: Record<number, number>;
}

interface FidelityReport {
  averageFidelity: number;
  perQubitFidelity: number[];
  gateErrorRate: number;
  decoherenceError: number;
  noiseModel: string;
  totalShots: number;
}
```

### 4.2 状态管理 (Zustand Store)
- `circuitStore`: 当前电路、子电路、撤销/重做历史
- `simulationStore`: 模拟结果、运行状态
- `uiStore`: 面板可见性、选中门、拖拽状态
- `topologyStore`: 当前设备拓扑、验证结果

## 5. 组件架构

```
App/
├── components/
│   ├── CircuitCanvas/       # WebGL 电路画布
│   │   ├── QubitLine.tsx    # 量子比特水平线
│   │   ├── GateNode.tsx     # 量子门方块
│   │   ├── Connection.tsx   # 纠缠连接线
│   │   └── GridBackground.tsx
│   ├── GateLibrary/         # 门库面板
│   │   ├── GateCategory.tsx
│   │   └── DraggableGate.tsx
│   ├── PropertiesPanel/     # 属性面板
│   │   ├── GateProperties.tsx
│   │   └── CircuitProperties.tsx
│   ├── ResultsPanel/        # 模拟结果
│   │   ├── ProbabilityHistogram.tsx
│   │   └── StateVectorViewer.tsx
│   ├── CodePanel/           # 代码面板
│   │   ├── QASMEditor.tsx
│   │   └── QiskitEditor.tsx
│   ├── Toolbar/             # 顶部工具栏
│   └── TopologyViewer/      # 设备拓扑可视化
├── stores/                  # Zustand 状态
├── hooks/                   # 自定义 Hooks
├── utils/                   # 工具函数 (QASM 解析等)
└── services/                # API 服务
```
