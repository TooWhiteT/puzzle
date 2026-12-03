import { generateDefinitionV3 } from '@puzzle/puzzle-core';
import type { Cut } from '@puzzle/puzzle-core';
declare const self: DedicatedWorkerGlobalScope;
self.onmessage = (
  event: MessageEvent<{ cut: Cut; width: number; height: number; target: number; seed: string }>,
) => {
  try {
    const r = event.data;
    self.postMessage(generateDefinitionV3(r.cut, r.width, r.height, r.target, r.seed));
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : '切割失败' });
  }
};
