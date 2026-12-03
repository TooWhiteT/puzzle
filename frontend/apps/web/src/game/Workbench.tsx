import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import {
  assistanceAllowed,
  CUTS,
  PLAYS,
  RULES,
  SCATTERS,
  previewPieceCountV3,
  recommendedScatter,
} from '@puzzle/puzzle-core';
import type { Assistance, Cut, Play, Rule, Scatter } from '@puzzle/puzzle-core';
import { GameCanvas } from './GameCanvas';
import type { ViewActions } from './GameCanvas';
import { createSession, runSession } from './runtime';
import type { Session, SessionOptions } from './runtime';
import './workbench.css';

const CUT_LABEL: Record<Cut, string> = {
  square: '方块',
  classic: '经典凹凸',
  'geometric-template': '几何模板',
  voronoi: 'Voronoi',
};
const PLAY_LABEL: Record<Play, string> = {
  fixed: '固定拼图板',
  free: '自由拼图桌',
  mixed: '混合拼图',
};
const RULE_LABEL: Record<Rule, string> = {
  casual: '休闲',
  classic: '经典',
  challenge: '挑战',
  expert: '专家',
};
const SCATTER_LABEL: Record<Scatter, string> = {
  random: '随机散落',
  grid: '整齐网格',
  mixed: '桌面与托盘',
  tray: '全部托盘',
};
function initialOptions(): SessionOptions {
  const p = new URLSearchParams(location.search);
  const cut = CUTS.find((c) => c === p.get('cut')) ?? 'square';
  const play = PLAYS.find((c) => c === p.get('play')) ?? 'free';
  const rule = RULES.find((c) => c === p.get('rule')) ?? 'casual';
  const scatter = SCATTERS.find((c) => c === p.get('scatter')) ?? 'auto';
  const target = Number(p.get('pieces') ?? '64');
  const seconds = p.has('seconds') ? Number(p.get('seconds')) : undefined;
  return {
    cut,
    play,
    rule,
    scatter,
    target: Number.isInteger(target) && target >= 4 && target <= 1000 ? target : 64,
    ...(seconds !== undefined && Number.isInteger(seconds) && seconds >= 60 && seconds <= 86400
      ? { seconds }
      : {}),
  };
}
function time(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export function Workbench() {
  const [draft, setDraft] = useState<SessionOptions>(initialOptions);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const current = useRef<Session | null>(null);
  const create = useCallback(async (options: SessionOptions) => {
    pending.current?.abort();
    const abort = new AbortController();
    pending.current = abort;
    if (current.current?.bridge.getState().status === 'RUNNING')
      current.current.bridge.submit({ type: 'PAUSE' });
    setLoading(true);
    setError('');
    try {
      const next = await createSession(options, abort.signal);
      if (abort.signal.aborted) {
        next.bridge.dispose();
        return;
      }
      const previous = current.current;
      current.current = next;
      setSession(next);
      previous?.bridge.dispose();
    } catch (e) {
      if (!abort.signal.aborted) setError(e instanceof Error ? e.message : '拼图创建失败');
    } finally {
      if (!abort.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return create(initialOptions());
    });
    return () => {
      active = false;
      pending.current?.abort();
      current.current?.bridge.dispose();
    };
  }, [create]);
  const targetValid = Number.isInteger(draft.target) && draft.target >= 4 && draft.target <= 1000;
  const actual = useMemo(
    () => (targetValid ? previewPieceCountV3(draft.cut, 8, 5, draft.target) : null),
    [draft.cut, draft.target, targetValid],
  );
  const form = (
    <form
      className="creation-panel"
      onSubmit={(e) => {
        e.preventDefault();
        void create(draft);
      }}
    >
      <label>
        切割方式
        <select
          aria-label="切割方式"
          value={draft.cut}
          onChange={(e) => setDraft({ ...draft, cut: e.target.value as Cut })}
        >
          {CUTS.map((c) => (
            <option key={c} value={c}>
              {CUT_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        操作模式
        <select
          aria-label="操作模式"
          value={draft.play}
          onChange={(e) => setDraft({ ...draft, play: e.target.value as Play })}
        >
          {PLAYS.map((c) => (
            <option key={c} value={c}>
              {PLAY_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        规则模式
        <select
          aria-label="规则模式"
          value={draft.rule}
          onChange={(e) => setDraft({ ...draft, rule: e.target.value as Rule })}
        >
          {RULES.map((c) => (
            <option key={c} value={c}>
              {RULE_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label>
        目标片数
        <input
          aria-label="目标片数"
          type="number"
          min="4"
          max="1000"
          step="1"
          required
          value={draft.target}
          onChange={(e) => setDraft({ ...draft, target: Number(e.target.value) })}
        />
        <small>实际 {actual ?? '—'} 片</small>
      </label>
      <label>
        初始摆放
        <select
          aria-label="初始摆放"
          value={draft.scatter}
          onChange={(e) => setDraft({ ...draft, scatter: e.target.value as Scatter | 'auto' })}
        >
          <option value="auto">
            自动 · {actual ? SCATTER_LABEL[recommendedScatter(actual)] : '—'}
          </option>
          {SCATTERS.map((c) => (
            <option key={c} value={c}>
              {SCATTER_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      {draft.rule === 'challenge' && (
        <label>
          挑战时限（秒）
          <input
            aria-label="挑战时限（秒）"
            type="number"
            min="60"
            max="86400"
            step="1"
            required
            value={draft.seconds ?? Math.max(60, 6 * (actual ?? 4)) * 2}
            onChange={(e) => setDraft({ ...draft, seconds: Number(e.target.value) })}
          />
        </label>
      )}
      <button type="submit" disabled={loading || !targetValid}>
        创建拼图
      </button>
    </form>
  );
  return (
    <main className="workbench m3-workbench">
      <header className="game-heading">
        <div className="heading-title">
          <span className="brand-mark">▧</span>
          <div>
            <p className="game-eyebrow">给自己一段安静的时间</p>
            <h1>
              山间留白 <span>拼图桌</span>
            </h1>
          </div>
        </div>
        <span>本地单局 · 刷新不保存</span>
      </header>
      {session ? (
        <Attempt
          key={session.id}
          session={session}
          form={form}
          loading={loading}
          error={error}
          retry={() => void create(session.options)}
        />
      ) : (
        <>
          {form}
          <p role="status">{error || '正在切割拼图…'}</p>
        </>
      )}
      <div className="below-workbench">
        <span>无须登录，在这里专心拼图。</span>
        <a href="?legacy=1">v2 基础演示</a>
      </div>
    </main>
  );
}
function Attempt({
  session,
  form,
  loading,
  error,
  retry,
}: {
  readonly session: Session;
  readonly form: React.ReactNode;
  readonly loading: boolean;
  readonly error: string;
  readonly retry: () => void;
}) {
  const { bridge } = session;
  const ui = useStore(bridge.store);
  const [actions, setActions] = useState<ViewActions | null>(null);
  const bind = useCallback((a: ViewActions | null) => setActions(a), []);
  const [reference, setReference] = useState('');
  const [preview, setPreview] = useState(false);
  const [views, setViews] = useState(() => ({
    ghost: false,
    edges: false,
    minimap: matchMedia('(min-width:720px)').matches,
    background: '#e9eee5',
  }));
  const [renderRetry, setRenderRetry] = useState(0);
  const [exited, setExited] = useState(false);
  const [mounted, setMounted] = useState(true);
  const summary = ui.summary,
    status = summary.status,
    running = status === 'RUNNING';
  const ready = ui.phase === 'ready' || ui.phase === 'restored';
  const terminal = status === 'COMPLETED' || status === 'TIMED_OUT';
  const enabled = running && ready && !loading && !exited;
  const masked =
    loading || exited || status === 'READY' || status === 'PAUSED' || status === 'TIMED_OUT';
  useEffect(() => runSession(session), [session]);
  useEffect(() => {
    actions?.views(views);
  }, [actions, views, ready]);
  const assist = (assistance: Assistance, action: () => void) => {
    const result = bridge.submit({ type: 'USE_ASSISTANCE', assistance });
    if (result.status === 'APPLIED' && result.effect === 'COMMAND') action();
  };
  const changeView = (name: 'ghost' | 'edges' | 'minimap') => {
    if (views[name]) setViews({ ...views, [name]: false });
    else assist(name, () => setViews({ ...views, [name]: true }));
  };
  const exit = () => {
    if (!terminal) bridge.submit({ type: 'EXIT' });
    setPreview(false);
    setExited(true);
  };
  const message = error || ui.error;
  return (
    <>
      {(status !== 'TIMED_OUT' || exited) && (
        <details
          className="session-setup"
          key={status === 'READY' ? 'ready' : 'started'}
          open={status === 'READY'}
          onToggle={(event) => {
            if (event.currentTarget.open && running) bridge.submit({ type: 'PAUSE' });
          }}
        >
          <summary>
            新局设置 · {CUT_LABEL[bridge.config.cutStrategy]} / {PLAY_LABEL[bridge.config.playMode]}{' '}
            / {RULE_LABEL[bridge.config.ruleMode]}
          </summary>
          {form}
        </details>
      )}
      <section className="game-shell" aria-label="拼图工作台">
        <div className="game-status">
          <div className="puzzle-meta">
            <span className="status-dot" />
            <strong>{summary.actualPieceCount} 片</strong>
            <span>
              {CUT_LABEL[bridge.config.cutStrategy]} · {PLAY_LABEL[bridge.config.playMode]} ·{' '}
              {RULE_LABEL[bridge.config.ruleMode]}
            </span>
            <span>不旋转</span>
          </div>
          <div className="progress-status">
            <span>完成进度</span>
            <strong data-testid="progress">
              {Math.floor(summary.progress.basisPoints / 100)}%
            </strong>
            <output
              data-testid="timer"
              aria-label={summary.remainingMs === null ? '有效用时' : '剩余时间'}
            >
              {time(summary.remainingMs ?? summary.clock.elapsedMs)}
            </output>
          </div>
        </div>
        {status !== 'TIMED_OUT' && !exited && (
          <div className="game-tools">
            <div className="tool-group">
              <button
                disabled={!enabled || !summary.canUndo}
                onClick={() => bridge.submit({ type: 'UNDO' })}
              >
                撤销 <kbd>{summary.undoDepth}</kbd>
              </button>
              <button
                disabled={
                  !enabled || ui.selectionSize !== 1 || ui.selection?.inTray || ui.selectionLocked
                }
                onClick={() =>
                  bridge.submit({ type: 'RETURN_TO_TRAY', pieceId: ui.selection?.pieceId })
                }
              >
                放回托盘
              </button>
            </div>
            <div className="tool-group">
              <button
                aria-pressed={preview}
                disabled={!enabled || !assistanceAllowed(bridge.config.ruleMode, 'preview')}
                onClick={() =>
                  preview ? setPreview(false) : assist('preview', () => setPreview(true))
                }
              >
                原图预览
              </button>
              <button
                aria-pressed={views.ghost}
                disabled={!enabled || !assistanceAllowed(bridge.config.ruleMode, 'ghost')}
                onClick={() => changeView('ghost')}
              >
                幽灵参考
              </button>
              <button
                aria-pressed={views.edges}
                disabled={!enabled}
                onClick={() => changeView('edges')}
              >
                边缘筛选
              </button>
              <button
                disabled={!enabled}
                onClick={() => bridge.submit({ type: 'ORGANIZE_PIECES' })}
              >
                自动整理
              </button>
              <button
                aria-pressed={views.minimap}
                disabled={!enabled}
                onClick={() => changeView('minimap')}
              >
                小地图
              </button>
            </div>
            <div className="tool-group">
              <label>
                背景
                <select
                  aria-label="桌面背景"
                  disabled={!enabled}
                  value={views.background}
                  onChange={(e) => setViews({ ...views, background: e.target.value })}
                >
                  <option value="#e9eee5">苔绿</option>
                  <option value="#ede5da">暖砂</option>
                  <option value="#303d40">深岩</option>
                </select>
              </label>
              <button disabled={!enabled} aria-label="缩小" onClick={() => actions?.zoom(0.8)}>
                −
              </button>
              <button disabled={!enabled} aria-label="放大" onClick={() => actions?.zoom(1.25)}>
                ＋
              </button>
              <button disabled={!enabled} aria-label="适应画面" onClick={() => actions?.fit()}>
                适应画面
              </button>
              <button
                disabled={!running}
                onClick={() => {
                  bridge.submit({ type: 'PAUSE' });
                  setPreview(false);
                }}
              >
                暂停
              </button>
            </div>
          </div>
        )}
        <div className={`stage-container${masked ? ' masked-stage' : ''}`}>
          {mounted && !exited && (
            <GameCanvas
              bridge={bridge}
              retry={renderRetry}
              onActions={bind}
              onReference={setReference}
            />
          )}
          {!masked && ready && (
            <div className="tray-caption">
              <strong>碎片托盘</strong>
              <span>
                {ui.trayCount} 片{views.edges ? ' · 仅边缘' : ''}
              </span>
            </div>
          )}
          {(loading || !ready) && !exited && status !== 'TIMED_OUT' && (
            <div className="stage-message" role="status">
              <strong>
                {ui.phase === 'error'
                  ? '画面暂时无法显示'
                  : loading
                    ? '正在切割拼图…'
                    : '正在准备画面…'}
              </strong>
              {ui.phase === 'error' && (
                <>
                  <p>{ui.error}</p>
                  <button onClick={() => setRenderRetry((v) => v + 1)}>重新载入画面</button>
                </>
              )}
            </div>
          )}
          {ready && !loading && status === 'READY' && !exited && (
            <div className="stage-message">
              <strong>拼图已就绪</strong>
              <p>
                {summary.actualPieceCount} 片 · {PLAY_LABEL[bridge.config.playMode]} ·{' '}
                {RULE_LABEL[bridge.config.ruleMode]}
              </p>
              <p>
                {summary.remainingMs === null
                  ? '点击开始后计时'
                  : `限时 ${time(bridge.config.timeLimitMs ?? 0)}，暂停或退出仍继续倒计时`}
              </p>
              <button
                onClick={() => {
                  bridge.submit({ type: 'START' });
                  actions?.fit();
                }}
              >
                开始
              </button>
            </div>
          )}
          {status === 'PAUSED' && !exited && (
            <div className="stage-message">
              <strong>已暂停操作</strong>
              <p>{bridge.config.ruleMode === 'challenge' ? '挑战倒计时继续' : '有效用时已暂停'}</p>
              <button onClick={() => bridge.submit({ type: 'RESUME' })}>继续</button>
              <button onClick={exit}>退出</button>
            </div>
          )}
          {status === 'COMPLETED' && !exited && (
            <div className="completion-note" role="status">
              <span>✓</span>
              <div>
                <strong>每一块，都找到了伙伴。</strong>
                <p>
                  本局评分 <output data-testid="local-score">{summary.score}</output> · 用时{' '}
                  {time(summary.clock.elapsedMs)} · 已冻结
                </p>
                <small>仅本地单局结果，不计入积分或排行榜</small>
              </div>
              <button onClick={retry}>再拼一局</button>
              <button onClick={exit}>退出</button>
            </div>
          )}
          {status === 'TIMED_OUT' && !exited && (
            <div className="stage-message" role="status">
              <strong>挑战已超时</strong>
              <p>本次尝试已结束</p>
              <button onClick={retry}>重试</button>
              <button onClick={exit}>退出</button>
            </div>
          )}
          {exited && (
            <div className="stage-message">
              <strong>{status === 'TIMED_OUT' ? '挑战已结束' : '已退出拼图桌'}</strong>
              {!terminal && (
                <>
                  <p>
                    {bridge.config.ruleMode === 'challenge'
                      ? '挑战倒计时仍在继续'
                      : '有效用时已暂停'}
                  </p>
                  <button
                    onClick={() => {
                      setExited(false);
                    }}
                  >
                    返回本局
                  </button>
                </>
              )}
              <button onClick={retry}>重试</button>
            </div>
          )}
          {preview && enabled && reference && (
            <ReferencePreview source={reference} close={() => setPreview(false)} />
          )}
        </div>
        <footer className="game-footer">
          <span role={message ? 'alert' : undefined}>
            {message ||
              (terminal
                ? '本次尝试已结束'
                : ui.selectionLocked
                  ? '已锁定，撤销可恢复落板前状态'
                  : '拖动释放后自动吸附 · 双指缩放 · 空白处平移 · 最多撤销50步')}
          </span>
          <span data-testid="game-status">{status}</span>
        </footer>
        <details className="game-statistics">
          <summary>本局统计</summary>
          <p>
            操作 {summary.statistics.moves} · 撤销 {summary.statistics.undos} · 合并{' '}
            {summary.statistics.merges} · 辅助{' '}
            {Object.values(summary.statistics.assistance).reduce((a, b) => a + b, 0)} · 有效用时{' '}
            {time(summary.clock.elapsedMs)}
          </p>
          <p>辅助与撤销不扣分；整理保留组合和托盘。刷新后本局不保存。</p>
        </details>
      </section>
      {new URLSearchParams(location.search).get('test') === '1' && (
        <div className="test-controls">
          <button onClick={() => setMounted((v) => !v)}>{mounted ? '卸载渲染' : '挂载渲染'}</button>
          <output data-testid="sequence">{summary.sequence}</output>
          <output data-testid="tray-count">{ui.trayCount}</output>
        </div>
      )}
    </>
  );
}
function ReferencePreview({
  source,
  close,
}: {
  readonly source: string;
  readonly close: () => void;
}) {
  const [position, setPosition] = useState({ x: 24, y: 20 });
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    origin: { x: number; y: number };
  } | null>(null);
  return (
    <aside
      className="reference-preview"
      aria-label="原图预览窗口"
      style={{ left: position.x, top: position.y }}
    >
      <header
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, origin: position };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d && d.id === e.pointerId) {
            const stage = e.currentTarget.closest('.stage-container')?.getBoundingClientRect();
            setPosition({
              x: Math.max(0, Math.min((stage?.width ?? 500) - 100, d.origin.x + e.clientX - d.x)),
              y: Math.max(0, Math.min((stage?.height ?? 500) - 70, d.origin.y + e.clientY - d.y)),
            });
          }
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        原图参考
        <button onClick={close} aria-label="关闭原图预览">
          ×
        </button>
      </header>
      <div className="reference-image">
        <img
          src={source}
          alt="山间留白原图"
          style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
          draggable={false}
        />
      </div>
      <footer>
        <button aria-label="缩小原图" onClick={() => setZoom((v) => Math.max(0.5, v / 1.25))}>
          −
        </button>
        <span>预览时计时继续</span>
        <button aria-label="放大原图" onClick={() => setZoom((v) => Math.min(3, v * 1.25))}>
          ＋
        </button>
      </footer>
    </aside>
  );
}
