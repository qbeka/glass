// Public surface. Maths, springs and low-level helpers live in '@qbeka/glass/core'.
export { createGlass, retone } from './dom/glass-element';
export type { GlassOptions, GlassPiece, GlassHandle, GlassSource, GlassStyle, ShapeOption } from './dom/glass-element';
export { GlassRenderer, hasWebGL2 } from './gl/renderer';
export type { GlassLayer, GlassShapeInput, BackgroundInput, RenderOptions } from './gl/renderer';
export { generateShard } from './core/shard';
export type { ShardOptions } from './core/shard';
export type { ShapeSpec } from './core/sdf';
export { materials, materialNames, resolveParams, beachPalette } from './materials';
export type { MaterialName, GlassParams, MaterialDef } from './materials';
export type { RendererKind } from './dom/support';
