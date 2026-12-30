import type { FlowChart, FlowKind } from '@mintplayer/react-bootstrap/flowchart';

/** The chart that is edited: a fan that goes on above 25 °C. */
export const FAN: FlowChart = {
  version: 1,
  blocks: [
    { id: 'start', kind: 'terminator', x: 200, y: 0, width: 160, height: 50, text: 'Start' },
    { id: 'read', kind: 'data', x: 200, y: 110, width: 160, height: 60, text: 'Read the sensor' },
    { id: 'warm', kind: 'decision', x: 190, y: 230, width: 180, height: 100, text: 'Above 25 °C?' },
    { id: 'on', kind: 'process', x: 200, y: 400, width: 160, height: 60, text: 'Fan on', tone: 'success' },
    { id: 'off', kind: 'process', x: 440, y: 400, width: 160, height: 60, text: 'Fan off' },
    { id: 'wait', kind: 'process', x: 200, y: 520, width: 160, height: 60, text: 'Wait a minute' },
  ],
  connections: [
    { id: 'c1', from: { block: 'start', port: 'out' }, to: { block: 'read', port: 'in' } },
    { id: 'c2', from: { block: 'read', port: 'out' }, to: { block: 'warm', port: 'in' } },
    { id: 'c3', from: { block: 'warm', port: 'yes' }, to: { block: 'on', port: 'in' }, label: 'yes' },
    { id: 'c4', from: { block: 'warm', port: 'no' }, to: { block: 'off', port: 'in' }, label: 'no' },
    { id: 'c5', from: { block: 'on', port: 'out' }, to: { block: 'wait', port: 'in' } },
    { id: 'c6', from: { block: 'off', port: 'out' }, to: { block: 'wait', port: 'in' } },
    { id: 'c7', from: { block: 'wait', port: 'out' }, to: { block: 'read', port: 'in' } },
  ],
};

/** Kinds of the app's own, with data. The `block` slot shows it. */
export const PIN_KINDS: readonly FlowKind[] = [
  { kind: 'set-pin', label: 'Set a pin', shape: 'data', width: 180, height: 60, data: () => ({ detail: 'Pin 13' }) },
  { kind: 'wait', label: 'Wait', shape: 'process', width: 180, height: 60, data: () => ({ detail: '500 ms' }) },
];

export const BLINK: FlowChart = {
  version: 1,
  blocks: [
    { id: 'high', kind: 'set-pin', x: 0, y: 0, width: 180, height: 60, text: 'LED on', data: { detail: 'Pin 13' } },
    { id: 'long', kind: 'wait', x: 0, y: 110, width: 180, height: 60, text: 'Wait', data: { detail: '1000 ms' } },
    { id: 'low', kind: 'set-pin', x: 0, y: 220, width: 180, height: 60, text: 'LED off', data: { detail: 'Pin 13' } },
    { id: 'short', kind: 'wait', x: 0, y: 330, width: 180, height: 60, text: 'Wait', data: { detail: '500 ms' } },
  ],
  connections: [
    { id: 'c1', from: { block: 'high', port: 'out' }, to: { block: 'long', port: 'in' } },
    { id: 'c2', from: { block: 'long', port: 'out' }, to: { block: 'low', port: 'in' } },
    { id: 'c3', from: { block: 'low', port: 'out' }, to: { block: 'short', port: 'in' } },
    { id: 'c4', from: { block: 'short', port: 'out' }, to: { block: 'high', port: 'in' } },
  ],
};

export const detailOf = (data: unknown): string => (data as { detail?: string } | undefined)?.detail ?? '';
