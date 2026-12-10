import '@fontsource-variable/inter-tight';
import '@fontsource-variable/inter';
import { createGlass } from '@qbeka/glass';
const q = new URLSearchParams(location.search);
const renderer = (q.get('r') ?? 'auto') as any;
// ?src=1 hands the photo to every panel, which turns on the WebGL path in any browser
const source = q.get('src') ? (document.querySelector('.photo') as HTMLImageElement) : null;
const handles = [
  createGlass(document.getElementById('a')!, { material: 'liquid', shape: 'pill', renderer, source, draggable: true }),
  createGlass(document.getElementById('b')!, { material: 'beach', shape: 'shard', seed: 4, renderer, source, draggable: true }),
  createGlass(document.getElementById('c')!, { material: 'frosted', renderer, source, draggable: true }),
  createGlass(document.getElementById('d')!, { material: 'fluted', renderer, source, draggable: true }),
  createGlass(document.getElementById('e')!, { material: 'rain', shape: 'circle', renderer, source, draggable: true }),
];
(window as any).__handles = handles;
Promise.all([document.fonts.ready, (document.querySelector('.photo') as HTMLImageElement).decode().catch(() => {})]).then(() => setTimeout(() => ((window as any).__ready = true), 600));
