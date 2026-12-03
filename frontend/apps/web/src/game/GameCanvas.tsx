import { useEffect, useRef, useState } from 'react';
import type { GameBridge, GameBridgeV3 } from '@puzzle/game-bridge';
import { GameController, PuzzleSurface } from '@puzzle/game-engine';
import { createDemoImage } from './demo';
import type { Point } from '@puzzle/puzzle-core';

export interface ViewActions {
  zoom(factor: number): void;
  fit(): void;
  views(views: { ghost: boolean; edges: boolean; minimap: boolean; background: string }): void;
}
export function GameCanvas({
  bridge,
  retry,
  onActions,
  onReference,
}: {
  readonly bridge: GameBridge | GameBridgeV3;
  readonly retry: number;
  readonly onActions: (actions: ViewActions | null) => void;
  readonly onReference?: (url: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState({ renderer: '', atlas: '' });
  useEffect(() => {
    if (!host.current) return;
    let active = true;
    let surface: PuzzleSurface | undefined;
    const parameters = new URLSearchParams(location.search);
    const controller = new GameController({
      renderer: parameters.get('renderer') === 'canvas' ? 'canvas' : 'auto',
      onPhase(phase, error) {
        if (active) {
          bridge.setPhase(phase, error);
          if (surface)
            setReport({ renderer: controller.rendererName, atlas: surface.atlas.atlas.mode });
          if (phase === 'ready' && surface?.atlas.reference)
            onReference?.(surface.atlas.reference.toDataURL('image/png'));
        }
      },
      async createSurface(scene, signal) {
        const image = await createDemoImage();
        signal.throwIfAborted();
        const result = await PuzzleSurface.create(scene, signal, {
          image,
          definition: bridge.definition,
          state: bridge.getState(),
          references: bridge.config.protocolVersion === 3,
          board: bridge.config.protocolVersion === 3 && bridge.config.playMode !== 'free',
          workerMode:
            parameters.get('worker') === 'main'
              ? 'main'
              : parameters.get('worker') === 'fail'
                ? 'fail'
                : 'auto',
          submit: (command) => bridge.submit(command),
          onSelection: (selection) => bridge.select(selection.pieceId === null ? null : selection),
        });
        if (!active) {
          result.dispose();
          signal.throwIfAborted();
        }
        surface = result;
        return result;
      },
    });
    const detach = bridge.attach(controller);
    if (parameters.get('test') === '1' && parameters.get('pause') === '1')
      controller.pauseRendering();
    onActions({
      zoom: (factor) => surface?.zoom(factor),
      fit: () => surface?.fit(),
      views: (views) => surface?.setViews(views),
    });
    void controller.mount(host.current).catch((error: unknown) => {
      if (active)
        bridge.setPhase('error', error instanceof Error ? error.message : '画面初始化失败');
    });
    // Read-only geometry + real command gateway for deterministic E2E/benchmark fixtures. No setState bypass.
    const debug = {
      state: () => bridge.getState(),
      definition: () => bridge.definition,
      snapshot: () => JSON.parse(bridge.serialize()) as unknown,
      diagnostics: () => surface?.diagnostics(),
      frames: () => surface?.frameTimes.slice() ?? [],
      inputFrames: () => surface?.inputFrameLatencies.slice() ?? [],
      resetFrames: () => {
        if (surface) {
          surface.frameTimes.length = 0;
          surface.inputFrameLatencies.length = 0;
        }
      },
      point(id: number) {
        const point = surface?.screenPiece(id);
        return point ? css(point) : null;
      },
      target(id: number, offset: Point) {
        if (!surface) return null;
        const piece = surface.registry.piece(id);
        const source = surface.screenPiece(id);
        const anchor =
          source && bridge.getState().tray.includes(id)
            ? surface.tray.hit(source)?.anchor
            : undefined;
        return css(
          surface.cameras.model.screen({
            x:
              (anchor?.x ??
                piece.origin.x + (piece.localBounds.minX + piece.localBounds.maxX) / 2) + offset.x,
            y:
              (anchor?.y ??
                piece.origin.y + (piece.localBounds.minY + piece.localBounds.maxY) / 2) + offset.y,
          }),
        );
      },
      project(point: Point) {
        return surface ? css(surface.cameras.model.screen(point)) : null;
      },
      command: (command: unknown) => bridge.submit(command),
      advanceTime: (ms: number) => {
        if (
          'clock' in bridge &&
          'advanceForTest' in bridge.clock &&
          typeof bridge.clock.advanceForTest === 'function'
        ) {
          bridge.clock.advanceForTest(ms);
          bridge.tick();
        }
      },
      fit: () => surface?.fit(),
      cancel: () => surface?.cancelInput(),
      renderer: () => controller.rendererName,
      pauseRendering: () => controller.pauseRendering(),
      resumeRendering: () => controller.resumeRendering(),
    };
    const css = (point: Point) => {
      const canvas = controller.canvas;
      const rect = canvas?.getBoundingClientRect();
      return {
        x: (rect?.left ?? 0) + (point.x / (canvas?.width ?? 1)) * (rect?.width ?? 1),
        y: (rect?.top ?? 0) + (point.y / (canvas?.height ?? 1)) * (rect?.height ?? 1),
      };
    };
    const debugWindow = window as Window & { puzzleDebug?: typeof debug };
    if (parameters.get('test') === '1' || parameters.get('benchmark') === '1')
      debugWindow.puzzleDebug = debug;
    return () => {
      active = false;
      if (debugWindow.puzzleDebug === debug) delete debugWindow.puzzleDebug;
      onActions(null);
      detach();
      controller.dispose();
    };
  }, [bridge, retry, onActions, onReference]);
  return (
    <div
      className="game-host"
      ref={host}
      data-testid="game-canvas"
      data-renderer={report.renderer}
      data-atlas={report.atlas}
      aria-label="自由拼图画布"
    />
  );
}
