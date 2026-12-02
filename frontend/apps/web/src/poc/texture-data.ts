export const textureSize = 64;

/** Tiny deterministic test atlas; no uploaded image or game geometry is involved. */
export function createTexturePixels(): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(textureSize * textureSize * 4);
  for (let y = 0; y < textureSize; y += 1) {
    for (let x = 0; x < textureSize; x += 1) {
      const offset = (y * textureSize + x) * 4;
      const isTeal = x < textureSize / 2 === y < textureSize / 2;
      pixels[offset] = isTeal ? 36 : 224;
      pixels[offset + 1] = isTeal ? 133 : 151;
      pixels[offset + 2] = isTeal ? 126 : 67;
      pixels[offset + 3] = 255;
    }
  }
  return pixels;
}
