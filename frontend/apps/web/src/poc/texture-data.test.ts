import { describe, expect, it } from 'vitest';
import { createTexturePixels, textureSize } from './texture-data';

describe('POC atlas', () => {
  it('has reproducible, opaque RGBA bytes and two distinguishable frames', () => {
    const pixels = createTexturePixels();
    expect(pixels).toEqual(createTexturePixels());
    expect(pixels.byteLength).toBe(textureSize * textureSize * 4);
    expect([...pixels.slice(0, 4)]).toEqual([36, 133, 126, 255]);
    expect([...pixels.slice(textureSize * 2, textureSize * 2 + 4)]).toEqual([224, 151, 67, 255]);
    for (let offset = 3; offset < pixels.length; offset += 4) {
      expect(pixels[offset]).toBe(255);
    }
  });
});
