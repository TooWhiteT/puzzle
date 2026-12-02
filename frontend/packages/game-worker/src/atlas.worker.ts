import { rasterAtlas } from './raster.js';
import type { AtlasReply, AtlasRequest } from './types.js';

self.onmessage = (event: MessageEvent<AtlasRequest>) => {
  void (async () => {
    const request = event.data;
    const image = await createImageBitmap(request.image);
    try {
      const result = await rasterAtlas(
        image,
        image.width,
        image.height,
        request.definition,
        request.options,
        (width, height) => {
          const canvas = new OffscreenCanvas(width, height);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Offscreen Canvas不可用');
          return {
            image: canvas,
            context,
            width,
            height,
            release() {
              canvas.width = 1;
              canvas.height = 1;
            },
          };
        },
        () => Promise.resolve(),
      );
      const pages = result.pages.map((page) =>
        (page.image as OffscreenCanvas).transferToImageBitmap(),
      );
      const reply: AtlasReply = {
        frames: result.frames,
        pages,
        pageSize: result.pageSize,
        bytes: result.bytes,
      };
      self.postMessage(reply, { transfer: pages });
    } finally {
      image.close();
    }
  })().catch((error: unknown) => {
    self.postMessage({ error: error instanceof Error ? error.message : '图片处理失败' });
  });
};
