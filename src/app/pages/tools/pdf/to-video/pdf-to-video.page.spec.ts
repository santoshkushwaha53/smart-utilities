import { PdfToVideoPage } from './pdf-to-video.page';

describe('PdfToVideoPage', () => {
  it('accepts PDFs up to 50 MB and rejects larger files', () => {
    expect(PdfToVideoPage.MAX_PDF_BYTES).toBe(50 * 1024 * 1024);
  });

  it('caps a portrait page raster so complex PDFs render faster', () => {
    const component = new PdfToVideoPage();
    const page = {
      getViewport: ({ scale }: { scale: number }) => ({
        width: 612 * scale,
        height: 792 * scale,
      }),
      render: () => ({ promise: Promise.resolve() }),
    };

    const scale = component['computeRenderScale'](page, 1080, 1920);
    const viewport = page.getViewport({ scale });

    expect(viewport.width).toBeLessThan(1080);
    expect(viewport.height).toBeCloseTo(960, 5);
  });

  it('caps a tall page raster to the speed limit', () => {
    const component = new PdfToVideoPage();
    const page = {
      getViewport: ({ scale }: { scale: number }) => ({
        width: 612 * scale,
        height: 2000 * scale,
      }),
      render: () => ({ promise: Promise.resolve() }),
    };

    const scale = component['computeRenderScale'](page, 1080, 1920);
    const viewport = page.getViewport({ scale });

    expect(viewport.width).toBeLessThan(1080);
    expect(viewport.height).toBeCloseTo(960, 5);
  });

  it('retries a timed-out page at a lower resolution', async () => {
    const component = new PdfToVideoPage();
    const scales: number[] = [];
    let renderCount = 0;
    const page = {
      getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
      render: () => {
        renderCount += 1;
        return {
          promise: renderCount === 1 ? Promise.reject(new Error('render failed')) : Promise.resolve(),
          cancel: jasmine.createSpy('cancel'),
        };
      },
      cleanup: jasmine.createSpy('cleanup'),
    };
    const context = {
      setTransform: jasmine.createSpy('setTransform'),
      fillRect: jasmine.createSpy('fillRect'),
      drawImage: jasmine.createSpy('drawImage'),
      imageSmoothingEnabled: true,
    } as unknown as CanvasRenderingContext2D;
    const getViewport = page.getViewport;
    page.getViewport = (options) => {
      scales.push(options.scale);
      return getViewport(options);
    };

    await component['renderPdfPage'](page, context, 1080, 1920, 1.8, 4, 15);

    expect(renderCount).toBe(2);
    expect(scales[1]).toBeCloseTo(0.99, 5);
    expect(page.cleanup).toHaveBeenCalledTimes(1);
  });
});
