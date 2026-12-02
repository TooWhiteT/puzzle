import { createTexturePixels, textureSize } from './texture-data';

self.onmessage = (event: MessageEvent<{ pixelsOnly: boolean }>) => {
  const pixels = createTexturePixels();
  if (typeof OffscreenCanvas !== 'undefined' && !event.data.pixelsOnly) {
    const canvas = new OffscreenCanvas(textureSize, textureSize);
    const context = canvas.getContext('2d');
    if (context) {
      context.putImageData(new ImageData(pixels, textureSize, textureSize), 0, 0);
      const bitmap = canvas.transferToImageBitmap();
      self.postMessage({ kind: 'bitmap', bitmap }, { transfer: [bitmap] });
      return;
    }
  }
  self.postMessage({ kind: 'pixels', buffer: pixels.buffer }, { transfer: [pixels.buffer] });
};
