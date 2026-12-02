import { createTexturePixels, textureSize } from './texture-data';

type WorkerTexture =
  | { readonly kind: 'bitmap'; readonly bitmap: ImageBitmap }
  | { readonly kind: 'pixels'; readonly buffer: ArrayBuffer };

export interface TextureSource {
  readonly canvas: HTMLCanvasElement;
  readonly mode: 'worker-bitmap' | 'worker-pixels' | 'main-thread';
}

function drawTexture(texture?: WorkerTexture): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  if (texture?.kind === 'bitmap') {
    try {
      context.drawImage(texture.bitmap, 0, 0);
    } finally {
      texture.bitmap.close();
    }
  } else {
    const pixels =
      texture?.kind === 'pixels' ? new Uint8ClampedArray(texture.buffer) : createTexturePixels();
    context.putImageData(new ImageData(pixels, textureSize, textureSize), 0, 0);
  }
  return canvas;
}

export async function loadTexture(signal: AbortSignal): Promise<TextureSource> {
  const parameters = new URLSearchParams(location.search);
  if (parameters.get('worker') === 'main' || typeof Worker === 'undefined') {
    return { canvas: drawTexture(), mode: 'main-thread' };
  }
  try {
    const texture = await new Promise<WorkerTexture>((resolve, reject) => {
      const worker = new Worker(new URL('./texture.worker.ts', import.meta.url), {
        type: 'module',
      });
      const finish = () => {
        worker.terminate();
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
      };
      const abort = () => {
        finish();
        reject(new DOMException('POC disposed', 'AbortError'));
      };
      const timeout = window.setTimeout(() => {
        finish();
        reject(new Error('Texture worker timed out'));
      }, 5000);
      signal.addEventListener('abort', abort, { once: true });
      worker.onmessage = (event: MessageEvent<WorkerTexture>) => {
        finish();
        resolve(event.data);
      };
      worker.onerror = (event) => {
        event.preventDefault();
        finish();
        reject(new Error('Texture worker failed'));
      };
      worker.postMessage({ pixelsOnly: parameters.get('texture') === 'pixels' });
      if (signal.aborted) abort();
    });
    if (signal.aborted) {
      if (texture.kind === 'bitmap') texture.bitmap.close();
      throw new DOMException('POC disposed', 'AbortError');
    }
    return {
      canvas: drawTexture(texture),
      mode: texture.kind === 'bitmap' ? 'worker-bitmap' : 'worker-pixels',
    };
  } catch (error) {
    if (signal.aborted) throw error;
    return { canvas: drawTexture(), mode: 'main-thread' };
  }
}
