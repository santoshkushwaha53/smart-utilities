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
});
