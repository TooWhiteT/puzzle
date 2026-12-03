import type { RenderResult, Point } from '@puzzle/puzzle-core';
import { isPlaying } from '@puzzle/puzzle-core';
import { ResourceScope } from './lifecycle.js';
import type { CameraRig } from './camera.js';
import type { RenderRegistry } from './rendering.js';

export interface TrayInputPort {
  hit(point: Point): { readonly pieceId: number; readonly anchor: Point } | undefined;
  scroll(delta: number): void;
  select(pieceId: number | null): void;
}
export interface PreviewPort {
  show(pieceId: number, point: Point, anchor: Point): void;
  hide(): void;
}
export interface Selection {
  readonly groupId: number | null;
  readonly pieceId: number | null;
  readonly inTray: boolean;
}
type Pending = {
  readonly start: Point;
  readonly anchor: Point;
  readonly groupId: number | null;
  readonly pieceId: number | null;
  readonly source: 'world' | 'tray' | 'pan';
  readonly touch: boolean;
};
export function quantizeOffset(point: Point): Point {
  const round = (value: number) => {
    if (!Number.isFinite(value)) throw new Error('无效拖动坐标');
    const magnitude = Math.floor(Math.abs(value) + 0.5);
    return value < 0 ? -magnitude : magnitude;
  };
  return { x: round(point.x), y: round(point.y) };
}
/** DOM pointer routing is render-only until a single successful release. */
export class PointerRouter {
  readonly #scope = new ResourceScope();
  readonly #pointers = new Map<number, Point>();
  #pending: Pending | undefined;
  #dragging = false;
  #scrolling = false;
  #enabled = true;
  #miniDragging = false;
  #last: Point | undefined;
  #selectedTray: { readonly pieceId: number; readonly anchor: Point } | undefined;
  #pinch:
    | {
        readonly distance: number;
        readonly midpoint: Point;
        readonly center: Point;
        readonly zoom: number;
      }
    | undefined;
  attempts = 0;
  phase = 'IDLE';
  lastInputAt = 0;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly cameras: CameraRig,
    readonly registry: RenderRegistry,
    readonly tray: TrayInputPort,
    readonly preview: PreviewPort,
    readonly submit: (command: unknown) => RenderResult,
    readonly onSelection: (selection: Selection) => void,
    readonly onView: () => void,
    readonly beforeGesture: () => void = () => {},
    readonly minimap?: { hit(point: Point): boolean; pan(point: Point): void },
  ) {
    this.#scope.listen(canvas, 'pointerdown', (event) => this.down(event as PointerEvent));
    this.#scope.listen(canvas, 'pointermove', (event) => this.move(event as PointerEvent));
    this.#scope.listen(canvas, 'pointerup', (event) => this.up(event as PointerEvent));
    this.#scope.listen(canvas, 'pointercancel', () => this.cancel());
    this.#scope.listen(canvas, 'lostpointercapture', (event) => {
      if (this.#pointers.has((event as PointerEvent).pointerId)) this.cancel();
    });
    this.#scope.listen(canvas, 'contextmenu', (event) => event.preventDefault());
    this.#scope.listen(canvas, 'wheel', (event) => this.wheel(event as WheelEvent), {
      passive: false,
    });
  }
  point(event: { readonly clientX: number; readonly clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * this.canvas.width) / Math.max(1, rect.width),
      y: ((event.clientY - rect.top) * this.canvas.height) / Math.max(1, rect.height),
    };
  }
  down(event: PointerEvent): void {
    if (!this.#enabled || (event.button !== 0 && event.button !== 2)) return;
    this.beforeGesture();
    event.preventDefault();
    const point = this.point(event);
    this.#pointers.set(event.pointerId, point);
    this.canvas.setPointerCapture(event.pointerId);
    if (this.#pointers.size >= 2) {
      this.#cancelGesture();
      this.#selectedTray = undefined;
      this.tray.select(null);
      const [a, b] = [...this.#pointers.values()];
      if (!a || !b) return;
      this.#pinch = {
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        center: { ...this.cameras.model.center },
        zoom: this.cameras.model.zoom,
      };
      this.phase = 'PINCH_ZOOMING';
      return;
    }
    this.#last = point;
    if (this.minimap?.hit(point)) {
      this.#miniDragging = true;
      this.minimap.pan(point);
      this.onView();
      this.phase = 'MINIMAP_PANNING';
      return;
    }
    if (this.cameras.inTray(point)) {
      const hit = this.tray.hit(point);
      this.#pending = {
        start: point,
        anchor: hit?.anchor ?? { x: 0, y: 0 },
        groupId: null,
        pieceId: hit?.pieceId ?? null,
        source: 'tray',
        touch: event.pointerType === 'touch',
      };
      this.phase = 'TRAY_PENDING';
      return;
    }
    const world = this.cameras.model.world(point);
    const hit =
      event.button === 0 && isPlaying(this.registry.state) ? this.registry.hit(world) : undefined;
    const group = hit ? this.registry.groups.get(hit.groupId) : undefined;
    if (hit && group) {
      this.#selectedTray = undefined;
      this.tray.select(null);
      this.registry.bringToFront(hit.groupId);
      this.onSelection({ groupId: hit.groupId, pieceId: hit.pieceId, inTray: false });
      this.#pending = {
        start: point,
        anchor: { x: world.x - group.group.offset.x, y: world.y - group.group.offset.y },
        groupId: hit.groupId,
        pieceId: hit.pieceId,
        source: 'world',
        touch: event.pointerType === 'touch',
      };
      this.phase = 'PIECE_PENDING';
    } else {
      this.#pending = {
        start: point,
        anchor: { x: 0, y: 0 },
        groupId: null,
        pieceId: null,
        source: 'pan',
        touch: event.pointerType === 'touch',
      };
      this.phase = 'CAMERA_PANNING';
    }
  }
  move(event: PointerEvent): void {
    if (!this.#enabled || !this.#pointers.has(event.pointerId)) return;
    this.lastInputAt = performance.now();
    event.preventDefault();
    const point = this.point(event);
    this.#pointers.set(event.pointerId, point);
    if (this.#miniDragging && !this.#pinch) {
      this.minimap?.pan(point);
      this.onView();
      return;
    }
    if (this.#pinch) {
      const [a, b] = [...this.#pointers.values()];
      if (!a || !b) return;
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const model = this.cameras.model;
      model.center = { ...this.#pinch.center };
      model.zoom = this.#pinch.zoom;
      model.zoomAt(
        this.#pinch.midpoint,
        (this.#pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.#pinch.distance,
      );
      model.pan(midpoint.x - this.#pinch.midpoint.x, midpoint.y - this.#pinch.midpoint.y);
      this.cameras.apply();
      this.onView();
      return;
    }
    const pending = this.#pending;
    if (!pending) return;
    const dx = point.x - pending.start.x;
    const dy = point.y - pending.start.y;
    if (
      this.#scrolling &&
      pending.source === 'tray' &&
      pending.pieceId !== null &&
      !this.cameras.inTray(point)
    ) {
      this.#scrolling = false;
      this.#dragging = true;
      this.phase = 'DRAGGING';
    }
    const threshold = (pending.touch ? 8 : 4) * this.cameras.layout.dpr;
    if (!this.#dragging && !this.#scrolling && Math.hypot(dx, dy) >= threshold) {
      const scrollAxis = this.cameras.layout.horizontal ? Math.abs(dx) : Math.abs(dy);
      const dragAxis = this.cameras.layout.horizontal ? Math.abs(dy) : Math.abs(dx);
      if (pending.source === 'tray' && this.cameras.inTray(point) && scrollAxis > dragAxis) {
        this.#scrolling = true;
        this.phase = 'TRAY_SCROLLING';
      } else if (pending.source !== 'pan' && pending.pieceId !== null) {
        this.#dragging = true;
        this.phase = 'DRAGGING';
      }
    }
    if (this.#scrolling && this.#last)
      this.tray.scroll(
        -(this.cameras.layout.horizontal ? point.x - this.#last.x : point.y - this.#last.y) /
          this.cameras.layout.dpr,
      );
    else if (this.#dragging) {
      const world = this.cameras.model.world(point);
      const offset = { x: world.x - pending.anchor.x, y: world.y - pending.anchor.y };
      if (pending.source === 'world' && pending.groupId !== null)
        this.registry.preview(pending.groupId, offset);
      else if (pending.pieceId !== null) this.preview.show(pending.pieceId, point, pending.anchor);
      this.onView();
    } else if (pending.source === 'pan' && this.#last && Math.hypot(dx, dy) >= threshold) {
      this.cameras.model.pan(point.x - this.#last.x, point.y - this.#last.y);
      this.cameras.apply();
      this.onView();
    }
    this.#last = point;
  }
  #commit(command: unknown): void {
    this.attempts += 1;
    this.submit(command);
  }
  up(event: PointerEvent): void {
    if (!this.#pointers.has(event.pointerId)) return;
    event.preventDefault();
    const point = this.point(event);
    this.#pointers.delete(event.pointerId);
    if (this.canvas.hasPointerCapture(event.pointerId))
      this.canvas.releasePointerCapture(event.pointerId);
    if (this.#miniDragging) {
      this.#miniDragging = false;
      this.#cancelGesture();
      return;
    }
    if (this.#pinch) {
      if (this.#pointers.size === 0) this.cancel();
      return;
    }
    const pending = this.#pending;
    // End preview before the synchronous bridge dispatches its authoritative patch.
    const dragged = this.#dragging;
    const scrolled = this.#scrolling;
    this.#cancelGesture();
    if (!pending || scrolled || !this.#enabled) return;
    if (dragged && pending.pieceId !== null) {
      if (this.cameras.inTray(point)) {
        if (pending.source === 'world')
          this.#commit({ type: 'RETURN_TO_TRAY', pieceId: pending.pieceId });
      } else if (this.#insideWorld(point)) {
        const world = this.cameras.model.world(point);
        const targetOffset = quantizeOffset({
          x: world.x - pending.anchor.x,
          y: world.y - pending.anchor.y,
        });
        this.#commit(
          pending.source === 'tray'
            ? { type: 'PLACE_FROM_TRAY', pieceId: pending.pieceId, targetOffset }
            : { type: 'MOVE_GROUP', groupId: pending.groupId, targetOffset },
        );
        this.#selectedTray = undefined;
        this.tray.select(null);
      }
    } else if (
      pending.source === 'tray' &&
      pending.pieceId !== null &&
      isPlaying(this.registry.state)
    ) {
      this.#selectedTray = { pieceId: pending.pieceId, anchor: pending.anchor };
      this.tray.select(pending.pieceId);
      this.onSelection({ groupId: pending.pieceId, pieceId: pending.pieceId, inTray: true });
    } else if (
      pending.source === 'pan' &&
      this.#selectedTray &&
      this.#insideWorld(point) &&
      Math.hypot(point.x - pending.start.x, point.y - pending.start.y) < 8 * this.cameras.layout.dpr
    ) {
      const world = this.cameras.model.world(point);
      const selected = this.#selectedTray;
      this.#selectedTray = undefined;
      this.tray.select(null);
      this.#commit({
        type: 'PLACE_FROM_TRAY',
        pieceId: selected.pieceId,
        targetOffset: quantizeOffset({
          x: world.x - selected.anchor.x,
          y: world.y - selected.anchor.y,
        }),
      });
    }
  }
  #insideWorld(point: Point): boolean {
    const v = this.cameras.layout.world;
    return point.x >= v.x && point.y >= v.y && point.x < v.x + v.width && point.y < v.y + v.height;
  }
  wheel(event: WheelEvent): void {
    if (!this.#enabled) return;
    event.preventDefault();
    const point = this.point(event);
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
    if (this.cameras.inTray(point)) this.tray.scroll((event.deltaY || event.deltaX) * factor);
    else {
      this.#cancelGesture();
      this.cameras.model.zoomAt(
        point,
        this.cameras.model.zoom * Math.exp(-event.deltaY * factor * 0.001),
      );
      this.cameras.apply();
      this.onView();
    }
  }
  #cancelGesture(): void {
    this.#miniDragging = false;
    this.registry.cancelPreview();
    this.preview.hide();
    this.#pending = undefined;
    this.#dragging = false;
    this.#scrolling = false;
    this.#last = undefined;
    this.phase = 'IDLE';
  }
  cancel(): void {
    this.#cancelGesture();
    if (this.#selectedTray) {
      this.#selectedTray = undefined;
      this.tray.select(null);
      this.onSelection({ groupId: null, pieceId: null, inTray: false });
    }
    const ids = [...this.#pointers.keys()];
    this.#pointers.clear();
    this.#pinch = undefined;
    for (const id of ids)
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
  }
  setEnabled(enabled: boolean): void {
    this.#enabled = enabled;
    if (!enabled) this.cancel();
  }
  dispose(): void {
    this.cancel();
    this.#scope.dispose();
  }
}
