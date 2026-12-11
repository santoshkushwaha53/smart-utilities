import { PdfToVideoPage } from './pdf-to-video.page';

describe('PdfToVideoPage', () => {
  it('renders a portrait page at the exact contain-fit width', () => {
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

    expect(viewport.width).toBeCloseTo(1080, 5);
    expect(viewport.height).toBeLessThan(1920);
  });

  it('renders a tall page at the exact contain-fit height', () => {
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
    expect(viewport.height).toBeCloseTo(1920, 5);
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
    } as unknown as CanvasRenderingContext2D;
    const getViewport = page.getViewport;
    page.getViewport = (options) => {
      scales.push(options.scale);
      return getViewport(options);
    };

    await component['renderPdfPage'](page, context, 1080, 1920, 1.8, 4, 15);

    expect(renderCount).toBe(2);
    expect(scales[1]).toBeCloseTo(1.17, 5);
    expect(page.cleanup).toHaveBeenCalledTimes(1);
  });
});
