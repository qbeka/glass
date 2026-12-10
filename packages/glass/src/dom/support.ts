export type RendererKind = 'svg' | 'webgl' | 'css';

/**
 * SVG filters inside backdrop-filter (needed to bend live DOM) only render in Chromium.
 * Safari and Firefox parse the value but draw nothing, so detection is by engine.
 */
export function supportsSvgBackdrop(): boolean {
  if (typeof navigator === 'undefined' || typeof CSS === 'undefined') return false;
  const ua = navigator.userAgent;
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
  const chromium = brands ? brands.some((b) => /Chromium/.test(b.brand)) : /Chrome\/\d+/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return chromium && CSS.supports('backdrop-filter', 'url(#a)');
}

export function supportsBackdropBlur(): boolean {
  if (typeof CSS === 'undefined') return false;
  return CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
}

export function pickRenderer(want: RendererKind | 'auto', hasSource: boolean, webgl: boolean): RendererKind {
  if (want !== 'auto') {
    if (want === 'webgl' && !webgl) return 'css';
    if (want === 'svg' && !supportsSvgBackdrop()) return 'css';
    return want;
  }
  if (hasSource && webgl) return 'webgl';
  if (supportsSvgBackdrop() && webgl) return 'svg';
  return 'css';
}
