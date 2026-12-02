import type { PuzzleDefinition } from '@puzzle/puzzle-core';
import type { PackedRect } from './packing.js';

export const STANDARD_QUALITY = Object.freeze({
  longSide: 2048,
  pageSize: 2048,
  budgetBytes: 96 * 1024 * 1024,
  padding: 3,
});
export interface AtlasOptions {
  readonly longSide: number;
  readonly pageSize: number;
  readonly budgetBytes: number;
  readonly padding: number;
}
export interface AtlasFrame extends PackedRect {
  readonly logicalOffsetX: number;
  readonly logicalOffsetY: number;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
}
export interface AtlasRequest {
  readonly image: Blob;
  readonly definition: PuzzleDefinition;
  readonly options: AtlasOptions;
}
export interface AtlasReply {
  readonly frames: readonly AtlasFrame[];
  readonly pages: readonly ImageBitmap[];
  readonly pageSize: number;
  readonly bytes: number;
}
