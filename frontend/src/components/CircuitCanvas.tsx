import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useCircuitStore } from '../stores/circuitStore';
import { GATE_LIBRARY, type GateType, type GateInfo, type QuantumGate } from '../types';

const GATE_WIDTH = 48;
const GATE_HEIGHT = 40;
const QUBIT_SPACING = 64;
const COLUMN_SPACING = 56;
const PADDING_LEFT = 80;
const PADDING_TOP = 40;

export default function CircuitCanvas() {
  const {
    circuit,
    addGate,
    removeGate,
    selectGate,
    selectedGateId,
    updateGate,
  } = useCircuitStore();

  const [dropTarget, setDropTarget] = useState<{ qubit: number; column: number } | null>(null);
  const [draggingGateId, setDraggingGateId] = useState<string | null>(null);
  const [hoveredGate, setHoveredGate] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const getGateColor = useCallback((type: GateType): string => {
    const info = GATE_LIBRARY.find((g) => g.type === type);
    return info?.color || '#00d4ff';
  }, []);

  const getGateSymbol = useCallback((gate: QuantumGate): string => {
    if (gate.type === 'SUB_CIRCUIT') return gate.subCircuitName?.slice(0, 3) || 'SC';
    const info = GATE_LIBRARY.find((g) => g.type === gate.type);
    if (!info) return '?';
    if (info.hasParams && gate.parameters && gate.parameters.length > 0) {
      return `${info.symbol}(${gate.parameters[0].toFixed(2)})`;
    }
    return info.symbol;
  }, []);

  const maxColumn = useMemo(() => {
    return circuit.gates.reduce((m, g) => Math.max(m, g.column), 0);
  }, [circuit.gates]);

  const totalWidth = Math.max(1200, PADDING_LEFT + (maxColumn + 8) * COLUMN_SPACING);
  const totalHeight = PADDING_TOP * 2 + circuit.numQubits * QUBIT_SPACING;

  const handleDrop = useCallback((e: React.DragEvent, targetQubit?: number, targetColumn?: number) => {
    e.preventDefault();
    const gateTypeData = e.dataTransfer.getData('gateType');
    const gateInfoData = e.dataTransfer.getData('gateInfo');

    let qubit: number;
    let column: number;

    if (targetQubit !== undefined && targetColumn !== undefined) {
      qubit = targetQubit;
      column = targetColumn;
    } else {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const x = e.clientX - rect.left + (containerRef.current?.scrollLeft || 0);
      const y = e.clientY - rect.top + (containerRef.current?.scrollTop || 0);

      qubit = Math.round((y - PADDING_TOP) / QUBIT_SPACING);
      column = Math.max(0, Math.floor((x - PADDING_LEFT - GATE_WIDTH / 2) / COLUMN_SPACING));
    }

    qubit = Math.max(0, Math.min(circuit.numQubits - 1, qubit));

    if (draggingGateId) {
      updateGate(draggingGateId, { column, qubits: [qubit] });
      setDraggingGateId(null);
    } else if (gateTypeData && gateInfoData) {
      try {
        const info = JSON.parse(gateInfoData) as GateInfo;
        const qubits: number[] = [qubit];
        if (info.numQubits >= 2 && qubit < circuit.numQubits - 1) {
          qubits.push(qubit + 1);
        }
        if (info.numQubits >= 3 && qubit < circuit.numQubits - 2) {
          qubits.push(qubit + 2);
        }
        addGate(gateTypeData as GateType, qubits, info.hasParams ? [Math.PI / 2] : undefined, column);
      } catch (err) {
        console.error('Failed to add gate:', err);
      }
    }

    setDropTarget(null);
  }, [circuit.numQubits, addGate, draggingGateId, updateGate]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left + (containerRef.current?.scrollLeft || 0);
    const y = e.clientY - rect.top + (containerRef.current?.scrollTop || 0);

    const qubit = Math.max(0, Math.min(circuit.numQubits - 1, Math.round((y - PADDING_TOP) / QUBIT_SPACING)));
    const column = Math.max(0, Math.floor((x - PADDING_LEFT - GATE_WIDTH / 2) / COLUMN_SPACING));
    setDropTarget({ qubit, column });
  }, [circuit.numQubits]);

  const handleDragLeave = useCallback(() => {
    setDropTarget(null);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedGateId) {
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) return;
        removeGate(selectedGateId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedGateId, removeGate]);

  const gatesByColumn = useMemo(() => {
    const map = new Map<number, QuantumGate[]>();
    for (const gate of circuit.gates) {
      if (!map.has(gate.column)) map.set(gate.column, []);
      map.get(gate.column)!.push(gate);
    }
    return map;
  }, [circuit.gates]);

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-auto bg-grid relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => handleDrop(e)}
      onClick={() => selectGate(null)}
    >
      <div
        className="relative"
        style={{ width: totalWidth, height: totalHeight, minWidth: '100%', minHeight: '100%' }}
      >
        <div className="absolute left-0 top-0 w-16 h-full flex flex-col py-10">
          {Array.from({ length: circuit.numQubits }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-end pr-3 text-sm font-mono text-slate-400"
              style={{ height: QUBIT_SPACING, marginTop: i === 0 ? -QUBIT_SPACING / 2 : 0 }}
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-quantum-border/50 text-quantum-cyan text-xs font-bold">
                q{i}
              </span>
            </div>
          ))}
        </div>

        {Array.from({ length: circuit.numQubits }).map((_, qubitIdx) => (
          <div key={`wire-${qubitIdx}`}>
            <div
              className="absolute left-16 qubit-line"
              style={{
                top: PADDING_TOP + qubitIdx * QUBIT_SPACING + GATE_HEIGHT / 2 - 1,
                left: PADDING_LEFT - 20,
                width: totalWidth - PADDING_LEFT,
              }}
            />
          </div>
        ))}

        {dropTarget && (
          <div
            className="absolute border-2 border-dashed border-quantum-cyan rounded-md opacity-60 pointer-events-none"
            style={{
              left: PADDING_LEFT + dropTarget.column * COLUMN_SPACING,
              top: PADDING_TOP + dropTarget.qubit * QUBIT_SPACING,
              width: GATE_WIDTH,
              height: GATE_HEIGHT,
              boxShadow: '0 0 20px rgba(0, 212, 255, 0.3)',
            }}
          />
        )}

        {Array.from(gatesByColumn.entries()).map(([column, gates]) => (
          <div key={`col-${column}`}>
            {gates.map((gate) => {
              const isSelected = gate.id === selectedGateId;
              const isHovered = gate.id === hoveredGate;
              const color = getGateColor(gate.type);
              const isMulti = gate.qubits.length > 1;
              const topQubit = Math.min(...gate.qubits);
              const bottomQubit = Math.max(...gate.qubits);
              const gateHeight = isMulti
                ? (bottomQubit - topQubit) * QUBIT_SPACING + GATE_HEIGHT
                : GATE_HEIGHT;

              return (
                <div key={gate.id}>
                  {isMulti && (
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        left: PADDING_LEFT + column * COLUMN_SPACING + GATE_WIDTH / 2 - 2,
                        top: PADDING_TOP + topQubit * QUBIT_SPACING + GATE_HEIGHT / 2,
                        width: 4,
                        height: (bottomQubit - topQubit) * QUBIT_SPACING,
                        background: color,
                        borderRadius: 2,
                        boxShadow: `0 0 10px ${color}80`,
                      }}
                    />
                  )}

                  {isMulti && gate.type === 'CNOT' && (
                    <div
                      className="absolute rounded-full border-2 pointer-events-none flex items-center justify-center"
                      style={{
                        left: PADDING_LEFT + column * COLUMN_SPACING + GATE_WIDTH / 2 - 8,
                        top: PADDING_TOP + gate.qubits[0] * QUBIT_SPACING + GATE_HEIGHT / 2 - 8,
                        width: 16,
                        height: 16,
                        borderColor: color,
                        background: color,
                      }}
                    >
                      <div className="w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-quantum-bg" />
                    </div>
                  )}

                  <div
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDraggingGateId(gate.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => setDraggingGateId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectGate(gate.id);
                    }}
                    onMouseEnter={() => setHoveredGate(gate.id)}
                    onMouseLeave={() => setHoveredGate(null)}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDrop(e, topQubit, column);
                    }}
                    className={`absolute gate-block transition-all duration-150 ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-offset-quantum-bg z-10 scale-105'
                        : 'z-0'
                    } ${isHovered ? 'shadow-lg' : ''}`}
                    style={{
                      left: PADDING_LEFT + column * COLUMN_SPACING,
                      top: PADDING_TOP + topQubit * QUBIT_SPACING + (isMulti ? 0 : 0),
                      width: GATE_WIDTH,
                      height: gateHeight,
                      backgroundColor: color + (isSelected ? '40' : '25'),
                      borderColor: color,
                      color: color,
                      boxShadow: isSelected || isHovered ? `0 0 20px ${color}50` : 'none',
                      fontSize: gate.type === 'U' || gate.type === 'SUB_CIRCUIT' ? '10px' : '13px',
                    }}
                    title={`${gate.type} on q[${gate.qubits.join(', ')}]`}
                  >
                    {getGateSymbol(gate)}
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {Array.from({ length: Math.ceil(totalWidth / COLUMN_SPACING) + 2 }).map((_, colIdx) => (
          <div
            key={`col-guide-${colIdx}`}
            className="absolute pointer-events-none opacity-20"
            style={{
              left: PADDING_LEFT + colIdx * COLUMN_SPACING - 1,
              top: 0,
              width: 1,
              height: totalHeight,
              background: 'linear-gradient(to bottom, transparent, #1e2d4a 20%, #1e2d4a 80%, transparent)',
            }}
          />
        ))}

        {circuit.gates.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center">
              <div className="text-6xl mb-4 animate-float">⚛️</div>
              <p className="text-slate-500 text-lg">Drag gates here to build your circuit</p>
              <p className="text-slate-600 text-sm mt-2">Start with a Hadamard (H) gate to create superposition</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
