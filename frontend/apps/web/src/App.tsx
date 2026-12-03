import { useState } from 'react';
import { PhaserPoc } from './poc/PhaserPoc';
import { Workbench } from './game/Workbench';
import { LegacyWorkbench } from './game/LegacyWorkbench';

export function App() {
  return new URLSearchParams(location.search).get('poc') === '1' ? (
    <CompatibilityPage />
  ) : new URLSearchParams(location.search).get('legacy') === '1' ? (
    <LegacyWorkbench />
  ) : (
    <Workbench />
  );
}
function CompatibilityPage() {
  const [mounted, setMounted] = useState(true);
  return (
    <main className="compatibility-page">
      <p className="eyebrow">PUZZLE / M0</p>
      <h1>拼图平台工程入口</h1>
      <p className="intro">玩家端已启动。这里用于检查浏览器渲染与输入的基础兼容性。</p>
      <div className="actions">
        <button type="button" onClick={() => setMounted((value) => !value)}>
          {mounted ? '卸载检查场景' : '挂载检查场景'}
        </button>
        <a href="?poc=1&renderer=canvas">Canvas 路径</a>
        <a href="?poc=1&worker=main">主线程纹理路径</a>
        <a href="/">返回拼图桌</a>
      </div>
      {mounted && <PhaserPoc />}
    </main>
  );
}
