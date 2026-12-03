import { useCallback, useMemo, useState } from 'react';
import { selectGrid } from '@puzzle/puzzle-core';
import { useStore } from 'zustand';
import { createDemoSession } from './demo';
import type { DemoFixture } from './demo';
import { GameCanvas } from './GameCanvas';
import type { ViewActions } from './GameCanvas';
import './workbench.css';

function Icon({ name }: { readonly name: 'undo' | 'fit' | 'minus' | 'plus' | 'tray' | 'help' }) {
  const paths = {
    undo: 'M9 4 4 9l5 5M4 9h9a7 7 0 0 1 7 7v3',
    fit: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    minus: 'M5 12h14',
    plus: 'M5 12h14M12 5v14',
    tray: 'M4 4h16v16H4zM4 14h5l2 3h2l2-3h5',
    help: 'M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3v1',
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function LegacyWorkbench() {
  const parameters = new URLSearchParams(location.search);
  const isTest = parameters.get('test') === '1';
  const initialTarget =
    parameters.get('pieces') === '1000'
      ? 1000
      : isTest && parameters.get('pieces') === '4'
        ? 4
        : 64;
  const fixture: DemoFixture =
    (isTest || parameters.get('benchmark') === '1') &&
    ['desktop', 'overlap', 'group'].includes(parameters.get('fixture') ?? '')
      ? (parameters.get('fixture') as DemoFixture)
      : 'tray';
  const [session, setSession] = useState(() => createDemoSession(initialTarget, fixture));
  const ui = useStore(session.bridge.store);
  const [target, setTarget] = useState(initialTarget);
  const definition = session.bridge.definition;
  const nextActual = useMemo(
    () => selectGrid(definition.logicalWidth, definition.logicalHeight, target).actualPieceCount,
    [definition, target],
  );
  const [actions, setActions] = useState<ViewActions | null>(null);
  const bindActions = useCallback((value: ViewActions | null) => setActions(value), []);
  const [help, setHelp] = useState(false);
  const [retry, setRetry] = useState(0);
  const [mounted, setMounted] = useState(true);
  const ready = ui.phase === 'ready' || ui.phase === 'restored';
  const complete = ui.summary.status === 'COMPLETED';
  const progress = complete ? 100 : Math.floor(ui.summary.progress.basisPoints / 100);
  const selected = ui.selection;
  const canReturn = ui.selectionSize === 1 && !ui.selection?.inTray && !complete;
  const restart = () => {
    const old = session.bridge;
    setSession(createDemoSession(target, fixture));
    setRetry(0);
    old.dispose();
  };
  return (
    <main className="workbench">
      <header className="game-heading">
        <div className="heading-title">
          <span className="brand-mark" aria-hidden="true">
            ▧
          </span>
          <div>
            <p className="game-eyebrow">给自己一段安静的时间</p>
            <h1>
              山间留白 <span>自由拼图</span>
            </h1>
          </div>
        </div>
        <div className="session-controls">
          <label>
            目标片数
            <select
              aria-label="目标片数"
              value={target}
              onChange={(event) => setTarget(Number(event.target.value))}
            >
              {isTest && <option value="4">4 · 测试</option>}
              <option value="64">64</option>
              <option value="1000">1000</option>
            </select>
            <small className="quantity-preview">实际 {nextActual} 片</small>
          </label>
          <button type="button" className="new-game" onClick={restart}>
            新开一局 <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>
      <section className="game-shell" aria-label="拼图工作台">
        <div className="game-status">
          <div className="puzzle-meta">
            <span className="status-dot" />
            <strong>{ui.summary.actualPieceCount} 片</strong>
            <span>方块切割</span>
            <span>不旋转</span>
          </div>
          <div className="progress-status">
            <span>完成进度</span>
            <strong data-testid="progress">{progress}%</strong>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="完成进度"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
        <div className="game-tools">
          <div className="tool-group">
            <button
              type="button"
              disabled={!ready || !ui.summary.canUndo}
              onClick={() => session.bridge.submit({ type: 'UNDO' })}
            >
              <Icon name="undo" />
              撤销 <kbd>{ui.summary.undoDepth}</kbd>
            </button>
            <button
              type="button"
              disabled={!ready || !canReturn}
              onClick={() => {
                const id = selected?.pieceId;
                if (id) session.bridge.submit({ type: 'RETURN_TO_TRAY', pieceId: id });
              }}
            >
              <Icon name="tray" />
              放回托盘
            </button>
          </div>
          <div className="tool-group view-tools">
            <button
              type="button"
              aria-label="缩小"
              onClick={() => actions?.zoom(0.8)}
              disabled={!ready}
            >
              <Icon name="minus" />
            </button>
            <button
              type="button"
              aria-label="放大"
              onClick={() => actions?.zoom(1.25)}
              disabled={!ready}
            >
              <Icon name="plus" />
            </button>
            <button
              type="button"
              aria-label="适应画面"
              onClick={() => actions?.fit()}
              disabled={!ready}
            >
              <Icon name="fit" />
              <span>适应画面</span>
            </button>
            <button
              type="button"
              aria-label="操作说明"
              aria-expanded={help}
              onClick={() => setHelp((value) => !value)}
            >
              <Icon name="help" />
            </button>
          </div>
        </div>
        <div className="stage-container">
          {mounted && (
            <GameCanvas
              key={session.id}
              bridge={session.bridge}
              retry={retry}
              onActions={bindActions}
            />
          )}
          <div className="tray-caption">
            <strong>碎片托盘</strong>
            <span>{ui.trayCount} 片</span>
          </div>
          {ready && ui.trayCount === ui.summary.actualPieceCount && (
            <div className="empty-workspace">
              <span aria-hidden="true">⌁</span>
              <p>从托盘取出第一块</p>
              <small>拖到桌面，或先点击碎片再点击桌面</small>
            </div>
          )}
          {mounted && !ready && ui.phase !== 'error' && (
            <div className="stage-message" role="status">
              <span className="loading-ring" />
              {ui.phase === 'context-lost' ? '正在恢复画面，拼图状态已保留' : '正在准备拼图…'}
            </div>
          )}
          {ui.phase === 'error' && (
            <div className="stage-message error-message" role="alert">
              <strong>画面暂时无法显示</strong>
              <p>{ui.error}</p>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                重新载入画面
              </button>
            </div>
          )}
          {complete && (
            <div className="completion-note" role="status">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>每一块，都找到了伙伴。</strong>
                <p>拼图已完成 · 结果已冻结</p>
              </div>
              <button type="button" onClick={restart}>
                再拼一局
              </button>
            </div>
          )}
          {help && (
            <div className="help-card">
              <strong>慢一点，拼到一起。</strong>
              <p>鼠标拖动拼块，滚轮缩放，拖动空白处平移。触屏用单指拖动、双指缩放。</p>
              <p>从托盘向桌面拖出碎片；沿托盘方向滑动可浏览。组合留在桌面，单块可以放回托盘。</p>
              <button type="button" onClick={() => setHelp(false)}>
                知道了
              </button>
            </div>
          )}
        </div>
        <footer className="game-footer">
          <span>
            {complete
              ? '拼图完成'
              : ui.error && ui.phase !== 'error'
                ? ui.error
                : ui.selection?.inTray
                  ? '已选中碎片，点击桌面即可放置'
                  : selected
                    ? `已选中 ${ui.selectionSize > 1 ? `${ui.selectionSize} 片组合` : '单块'} · 拖动释放后自动吸附`
                    : '释放时自动吸附 · 最多撤销 50 步'}
          </span>
          <span className="demo-label">基础演示 · 刷新不保存</span>
        </footer>
      </section>
      <div className="below-workbench">
        <span>无须登录，在这里专心拼图。</span>
        <a href="?poc=1">兼容性检查</a>
      </div>
      {isTest && (
        <div className="test-controls">
          <button type="button" onClick={() => setMounted((value) => !value)}>
            {mounted ? '卸载渲染' : '挂载渲染'}
          </button>
          <output data-testid="sequence">{ui.summary.sequence}</output>
          <output data-testid="core-revision">{ui.summary.revision}</output>
          <output data-testid="tray-count">{ui.trayCount}</output>
        </div>
      )}
    </main>
  );
}
