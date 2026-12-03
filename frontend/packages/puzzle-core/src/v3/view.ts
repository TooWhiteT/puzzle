import { ensure } from '../model.js';
import type {
  CommandResult,
  GameSummary,
  PuzzleConfig,
  PuzzleState,
  StatePatch,
} from '../model.js';
import { applyStatePatch } from '../state.js';
import { applyPatchV3 } from './engine.js';
import type { ConfigV3, PatchV3, ResultV3, StateV3, SummaryV3 } from './types.js';
export type RenderState = PuzzleState | StateV3;
export type RenderPatch = StatePatch | PatchV3;
export type RenderSummary = GameSummary | SummaryV3;
export type RenderConfig = PuzzleConfig | ConfigV3;
export type RenderResult = CommandResult | ResultV3;
export const isPlaying = (state: RenderState) =>
  state.status === 'ACTIVE' || state.status === 'RUNNING';
export function applyRenderPatch(state: RenderState, patch: RenderPatch): RenderState {
  if ('protocolVersion' in patch) {
    ensure('clock' in state, 'Mixed renderer patch version');
    return applyPatchV3(state, patch);
  }
  ensure(!('clock' in state), 'Mixed renderer patch version');
  return applyStatePatch(state, patch);
}
