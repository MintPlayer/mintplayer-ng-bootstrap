import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BsFlowSurface } from './gen/react/flow-surface/src/generated';
import { BsFlowSvg } from './gen/react/flow-svg/src/generated';

const query = new URLSearchParams(location.search);
function App() {
  const [tick, setTick] = useState(0);
  const [extra, setExtra] = useState(false);
  Object.assign(window, { setTick, setExtra: () => setExtra(true) });
  if (query.has('svg')) return <BsFlowSvg extra={extra} />;
  return (
    <BsFlowSurface cull={query.get('cull') !== '0'} memo={query.get('memo') === '1'} tick={tick} block={({ block }: { block: { text: string } }) => <b>{block.text}</b>} />
  );
}
createRoot(document.getElementById('app')!).render(<App />);
