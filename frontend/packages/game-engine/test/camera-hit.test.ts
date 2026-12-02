import { expect, it } from 'vitest';
import { createConfig, generateSquare, maximumWorkspace } from '@puzzle/puzzle-core';
import { CameraModel } from '../src/camera.js';
import { PieceHitGeometry, polygonContains, SpatialIndex } from '../src/hit-test.js';

const seed = '00000001000000020000000300000004';
const config = createConfig({
  imageId: 'test',
  imageVersion: '1',
  snapDistanceFp: 100,
  targetPieceCount: 9,
  cutSeed: seed,
  scatterSeed: seed,
});
const definition = generateSquare(config, 1, 1);
it('M2-10 preserves the pointer anchor and center/zoom across a viewport resize', () => {
  const camera = new CameraModel(definition);
  camera.workspace = maximumWorkspace(definition);
  camera.resize({ x: 0, y: 0, width: 900, height: 600 }, 1, 1, true);
  const pointer = { x: 250, y: 220 };
  const anchor = camera.world(pointer);
  camera.zoomAt(pointer, camera.zoom * 1.7);
  expect(camera.world(pointer).x).toBeCloseTo(anchor.x, 6);
  expect(camera.world(pointer).y).toBeCloseTo(anchor.y, 6);
  const center = { ...camera.center };
  const zoom = camera.zoom;
  camera.resize({ x: 0, y: 0, width: 400, height: 700 }, 1, 1, false);
  expect(camera.center).toEqual(center);
  expect(camera.zoom).toBe(zoom);
  camera.pan(1e10, -1e10);
  expect(Number.isFinite(camera.center.x)).toBe(true);
});
it('M2-12 spatial broad phase supports negative coordinates and exact geometry rejects group holes', () => {
  const index = new SpatialIndex(100);
  index.set(7, { minX: -150, minY: -20, maxX: 20, maxY: 120 });
  expect(index.point({ x: -101, y: -1 })).toEqual([7]);
  index.remove(7);
  expect(index.point({ x: -101, y: -1 })).toEqual([]);
  const geometry = new PieceHitGeometry(definition);
  const center = { x: definition.logicalWidth / 2, y: definition.logicalHeight / 2 };
  expect(
    definition.pieces
      .filter((piece) => piece.id !== 5)
      .some((piece) => geometry.contains(piece.id, center)),
  ).toBe(false);
  expect(geometry.contains(5, center)).toBe(true);
  expect(
    polygonContains(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 2 },
      ],
      { x: 1.8, y: 1.8 },
    ),
  ).toBe(false);
  expect(
    polygonContains(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 0, y: 2 },
      ],
      { x: 0, y: 1 },
    ),
  ).toBe(true);
});
