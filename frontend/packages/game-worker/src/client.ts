import { rasterAtlas } from './raster.js';
import type { RasterSurface } from './raster.js';
import type { AtlasFrame, AtlasReply, AtlasRequest } from './types.js';
import { generateDefinitionV3 } from '@puzzle/puzzle-core';
import type { Cut, GameDefinition } from '@puzzle/puzzle-core';
export { STANDARD_QUALITY } from './types.js';
export type { AtlasFrame, AtlasOptions } from './types.js';

export async function prepareReference(
  image: Blob,
  signal: AbortSignal,
): Promise<HTMLCanvasElement> {
  const decoded = await mainImage(image, signal);
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, 2048 / Math.max(decoded.width, decoded.height));
    const surface = canvasSurface(
      Math.max(1, Math.floor(decoded.width * scale)),
      Math.max(1, Math.floor(decoded.height * scale)),
    );
    surface.context.drawImage(decoded.image, 0, 0, surface.width, surface.height);
    return surface.image;
  } finally {
    decoded.close();
  }
}
export interface GeometryRequest {
  readonly cut: Cut;
  readonly width: number;
  readonly height: number;
  readonly target: number;
  readonly seed: string;
}
export async function prepareDefinition(
  request: GeometryRequest,
  signal: AbortSignal,
  mode: 'auto' | 'main' | 'fail' = 'auto',
): Promise<GameDefinition> {
  signal.throwIfAborted();
  if (mode !== 'main' && typeof Worker !== 'undefined') {
    try {
      return await new Promise<GameDefinition>((resolve, reject) => {
        const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), {
          type: 'module',
        });
        const cleanup = () => {
          worker.terminate();
          clearTimeout(timeout);
          signal.removeEventListener('abort', abort);
        };
        const abort = () => {
          cleanup();
          reject(new DOMException('切割任务已取消', 'AbortError'));
        };
        const timeout = setTimeout(() => {
          cleanup();
          reject(new Error('切割Worker超时'));
        }, 30000);
        signal.addEventListener('abort', abort, { once: true });
        worker.onmessage = (event: MessageEvent<GameDefinition | { error: string }>) => {
          cleanup();
          if ('error' in event.data) reject(new Error(event.data.error));
          else resolve(event.data);
        };
        worker.onerror = (event) => {
          event.preventDefault();
          cleanup();
          reject(new Error('切割Worker失败'));
        };
        if (signal.aborted) abort();
        else if (mode === 'fail') {
          cleanup();
          reject(new Error('测试切割回退'));
        } else worker.postMessage(request);
      });
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  // Fallback happens before START; there is no active game clock during generation.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  signal.throwIfAborted();
  return generateDefinitionV3(
    request.cut,
    request.width,
    request.height,
    request.target,
    request.seed,
  );
}

export interface PreparedAtlas {
  readonly frames: readonly AtlasFrame[];
  readonly pages: readonly HTMLCanvasElement[];
  readonly pageSize: number;
  readonly bytes: number;
  readonly mode: 'worker-bitmap' | 'main-thread';
  dispose(): void;
}
export function canvasSurface(
  width: number,
  height: number,
): RasterSurface & { readonly image: HTMLCanvasElement } {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  const context = image.getContext('2d');
  if (!context) throw new Error('浏览器不支持Canvas2D');
  return {
    image,
    context,
    width,
    height,
    release() {
      image.width = 1;
      image.height = 1;
    },
  };
}
function prepared(
  frames: readonly AtlasFrame[],
  pages: readonly HTMLCanvasElement[],
  pageSize: number,
  bytes: number,
  mode: PreparedAtlas['mode'],
): PreparedAtlas {
  let disposed = false;
  return {
    frames,
    pages,
    pageSize,
    bytes,
    mode,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const page of pages) {
        page.width = 1;
        page.height = 1;
      }
    },
  };
}
async function workerAtlas(
  request: AtlasRequest,
  signal: AbortSignal,
  fail: boolean,
): Promise<PreparedAtlas> {
  const reply = await new Promise<AtlasReply>((resolve, reject) => {
    const worker = new Worker(new URL('./atlas.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      finish();
      reject(new DOMException('图集任务已取消', 'AbortError'));
    };
    const timeout = window.setTimeout(() => {
      finish();
      reject(new Error('图集Worker超时'));
    }, 10000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<AtlasReply | { readonly error: string }>) => {
      finish();
      if ('error' in event.data) {
        reject(new Error(event.data.error));
        return;
      }
      if (signal.aborted) {
        event.data.pages.forEach((page) => page.close());
        reject(new DOMException('图集任务已取消', 'AbortError'));
        return;
      }
      resolve(event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      finish();
      reject(new Error('图集Worker失败'));
    };
    if (signal.aborted) abort();
    else if (fail) {
      finish();
      reject(new Error('测试Worker回退'));
    } else {
      try {
        worker.postMessage(request);
      } catch (error) {
        finish();
        reject(error);
      }
    }
  });
  const pages: HTMLCanvasElement[] = [];
  try {
    signal.throwIfAborted();
    if (
      reply.frames.length !== request.definition.actualPieceCount ||
      reply.bytes > request.options.budgetBytes ||
      reply.pages.length * reply.pageSize ** 2 * 4 !== reply.bytes
    )
      throw new Error('图集返回结构不完整');
    for (const bitmap of reply.pages) {
      const surface = canvasSurface(reply.pageSize, reply.pageSize);
      surface.context.drawImage(bitmap, 0, 0);
      pages.push(surface.image);
    }
    return prepared(reply.frames, pages, reply.pageSize, reply.bytes, 'worker-bitmap');
  } catch (error) {
    pages.forEach((page) => {
      page.width = 1;
      page.height = 1;
    });
    throw error;
  } finally {
    reply.pages.forEach((page) => page.close());
  }
}
async function mainImage(
  blob: Blob,
  signal: AbortSignal,
): Promise<{
  readonly image: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  close(): void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (signal.aborted) {
        bitmap.close();
        signal.throwIfAborted();
      }
      return {
        image: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        signal.removeEventListener('abort', abort);
        image.onload = null;
        image.onerror = null;
      };
      const abort = () => {
        cleanup();
        image.src = '';
        reject(new DOMException('解码已取消', 'AbortError'));
      };
      image.onload = () => {
        cleanup();
        resolve();
      };
      image.onerror = () => {
        cleanup();
        reject(new Error('图片无法解码'));
      };
      signal.addEventListener('abort', abort, { once: true });
      image.src = url;
      if (signal.aborted) abort();
    });
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => {
        image.src = '';
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Blob-only API: no URL loader, upload, telemetry, IndexedDB or network access. */
export async function prepareAtlas(
  request: AtlasRequest,
  signal: AbortSignal,
  mode: 'auto' | 'main' | 'fail' = 'auto',
): Promise<PreparedAtlas> {
  signal.throwIfAborted();
  if (mode !== 'main' && typeof Worker !== 'undefined') {
    try {
      return await workerAtlas(request, signal, mode === 'fail');
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const image = await mainImage(request.image, signal);
  try {
    const result = await rasterAtlas(
      image.image,
      image.width,
      image.height,
      request.definition,
      request.options,
      canvasSurface,
      () => new Promise<void>((resolve) => window.setTimeout(resolve, 0)),
      signal,
    );
    if (signal.aborted) {
      for (const page of result.pages) page.release();
      signal.throwIfAborted();
    }
    return prepared(
      result.frames,
      result.pages.map((page) => page.image as HTMLCanvasElement),
      result.pageSize,
      result.bytes,
      'main-thread',
    );
  } finally {
    image.close();
  }
}
