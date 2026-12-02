import { useState } from 'react';
import { PhaserPoc } from './poc/PhaserPoc';

export function App() {
  const [mounted, setMounted] = useState(true);
  return (
    <main>
      <p className="eyebrow">PUZZLE / M0</p>
      <h1>拼图平台工程入口</h1>
      <p className="intro">玩家端已启动。这里用于检查浏览器渲染与输入的基础兼容性。</p>
      <div className="actions">
        <button type="button" onClick={() => setMounted((value) => !value)}>
          {mounted ? '卸载检查场景' : '挂载检查场景'}
        </button>
        <a href="?renderer=canvas">Canvas 路径</a>
        <a href="?worker=main">主线程纹理路径</a>
      </div>
      {mounted && <PhaserPoc />}
    </main>
  );
}
