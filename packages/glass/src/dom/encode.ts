/**
 * PNG encoding off the main thread. Refraction maps reach the SVG filter as image urls, and
 * encoding them with toBlob or toDataURL blocks the page for tens of milliseconds per glass.
 * A small worker encodes them instead; without workers it falls back to toBlob.
 */
const SRC = `self.onmessage = async (e) => {
  const { id, bmp } = e.data;
  try {
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    self.postMessage({ id, blob: await c.convertToBlob({ type: 'image/png' }) });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};`;

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, [(b: Blob) => void, (e: Error) => void]>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw 0;
    const url = URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }));
    worker = new Worker(url);
    worker.onmessage = (e: MessageEvent<{ id: number; blob?: Blob; error?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.blob) w[0](e.data.blob);
      else w[1](new Error(e.data.error));
    };
    worker.onerror = () => {
      // A blocked or broken worker: settle what is waiting and fall back for good
      worker = null;
      for (const [, w] of waiting) w[1](new Error('worker failed'));
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

function viaToBlob(c: HTMLCanvasElement): Promise<string> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(URL.createObjectURL(b)) : rej(new Error('toBlob failed'))), 'image/png'));
}

/** A blob url holding the canvas as PNG. The canvas may be reused as soon as this returns. */
export function pngUrl(c: HTMLCanvasElement): Promise<string> {
  const w = getWorker();
  if (!w) return viaToBlob(c);
  const id = ++seq;
  return createImageBitmap(c)
    .then(
      (bmp) =>
        new Promise<Blob>((res, rej) => {
          waiting.set(id, [res, rej]);
          w.postMessage({ id, bmp }, [bmp]);
        }),
    )
    .then((b) => URL.createObjectURL(b))
    .catch(() => viaToBlob(c));
}
