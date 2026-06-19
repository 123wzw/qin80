import { useState } from 'react';
import Toolbar from './components/Toolbar';
import GateLibrary from './components/GateLibrary';
import CircuitCanvas from './components/CircuitCanvas';
import PropertiesPanel from './components/PropertiesPanel';
import ResultsPanel from './components/ResultsPanel';
import CodePanel from './components/CodePanel';
import TopologyPanel from './components/TopologyPanel';
import OptimizerPanel from './components/OptimizerPanel';
import NoisePanel from './components/NoisePanel';
import QMLPanel from './components/QMLPanel';
import QECPanel from './components/QECPanel';
import VQEPanel from './components/VQEPanel';

type RightPanel = 'properties' | 'results' | 'code' | 'topology' | 'optimizer' | 'noise' | 'qml' | 'qec' | 'vqe';

export default function App() {
  const [rightPanel, setRightPanel] = useState<RightPanel>('properties');

  return (
    <div className="h-screen w-screen flex flex-col bg-quantum-bg bg-quantum-radial overflow-hidden">
      <Toolbar rightPanel={rightPanel} setRightPanel={setRightPanel} />

      <div className="flex-1 flex overflow-hidden">
        <GateLibrary />

        <main className="flex-1 flex flex-col overflow-hidden">
          <CircuitCanvas />
        </main>

        <aside className="w-96 border-l border-quantum-border flex flex-col overflow-hidden">
          {rightPanel === 'properties' && <PropertiesPanel />}
          {rightPanel === 'results' && <ResultsPanel />}
          {rightPanel === 'code' && <CodePanel />}
          {rightPanel === 'topology' && <TopologyPanel />}
          {rightPanel === 'optimizer' && <OptimizerPanel />}
          {rightPanel === 'noise' && <NoisePanel />}
          {rightPanel === 'qml' && <QMLPanel />}
          {rightPanel === 'qec' && <QECPanel />}
          {rightPanel === 'vqe' && <VQEPanel />}
        </aside>
      </div>
    </div>
  );
}
