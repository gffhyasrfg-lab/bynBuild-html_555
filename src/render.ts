import { Doc, Layer, Mask, find } from './model';
export type Assets = Record<string, HTMLImageElement>;

const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** Alpha mask in a w*h box. Feather uses shadowBlur so it also works in Safari. */
function maskCanvas(m: Mask, w: number, h: number) {
  const c = make(w, h), g = c.getContext('2d')!;
  const cw = c.width, ch = c.height, short = Math.min(cw, ch);
  if (m.shape === 'linear') {
    const a = m.angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const half = (Math.abs(dx) * cw + Math.abs(dy) * ch) / 2 * (1 - m.inset / 100);
    const gr = g.createLinearGradient(cw / 2 - dx * half, ch / 2 - dy * half, cw / 2 + dx * half, ch / 2 + dy * half);
    gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
  } else {
    const blur = m.feather / 100 * short / 2;
    const pad = m.inset / 100 * short / 2 + blur / 2;
    const rw = Math.max(0, cw - pad * 2), rh = Math.max(0, ch - pad * 2);
    const away = blur ? cw * 3 + blur * 2 : 0;
    if (blur) { g.shadowColor = '#000'; g.shadowBlur = blur; g.shadowOffsetX = away; }
    g.fillStyle = '#000'; g.beginPath();
    if (m.shape === 'ellipse') g.ellipse(cw / 2 - away, ch / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
    else g.rect(pad - away, pad, rw, rh);
    g.fill();
  }
  if (m.invert) {
    const out = make(cw, ch), o = out.getContext('2d')!;
    o.fillRect(0, 0, cw, ch); o.globalCompositeOperation = 'destination-out'; o.drawImage(c, 0, 0);
    return out;
  }
  return c;
}

function drawContent(g: CanvasRenderingContext2D, l: Layer, assets: Assets, w: number, h: number) {
  if (l.type === 'image') { const img = assets[l.asset!]; if (img) g.drawImage(img, 0, 0, w, h); }
  else { g.fillStyle = l.color; g.fillRect(0, 0, w, h); }
}

function drawList(g: CanvasRenderingContext2D, list: Layer[], doc: Doc, assets: Assets) {
  for (let i = list.length - 1; i >= 0; i--) {
    const l = list[i];
    if (!l.visible || l.opacity <= 0) continue;
    const mask = l.mask?.enabled ? l.mask : undefined;
    g.save(); g.globalAlpha = l.opacity; g.globalCompositeOperation = l.blend;
    if (l.type === 'group') {
      const c = make(doc.w, doc.h), cg = c.getContext('2d')!;
      drawList(cg, l.children ?? [], doc, assets);
      if (mask) { cg.globalCompositeOperation = 'destination-in'; cg.drawImage(maskCanvas(mask, doc.w, doc.h), 0, 0); }
      g.drawImage(c, 0, 0);
    } else {
      g.translate(l.x + l.w / 2, l.y + l.h / 2);
      g.rotate(l.rot * Math.PI / 180);
      g.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
      g.translate(-l.w / 2, -l.h / 2);
      if (mask) {
        const k = Math.min(1, 4096 / Math.max(l.w, l.h));
        const c = make(l.w * k, l.h * k), cg = c.getContext('2d')!;
        drawContent(cg, l, assets, c.width, c.height);
        cg.globalCompositeOperation = 'destination-in'; cg.drawImage(maskCanvas(mask, c.width, c.height), 0, 0);
        g.drawImage(c, 0, 0, l.w, l.h);
      } else drawContent(g, l, assets, l.w, l.h);
    }
    g.restore();
  }
}

export function renderDoc(c: HTMLCanvasElement, doc: Doc, assets: Assets) {
  if (c.width !== doc.w || c.height !== doc.h) { c.width = doc.w; c.height = doc.h; }
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, doc.w, doc.h);
  drawList(g, doc.layers, doc, assets);
  if (doc.bg) { g.save(); g.globalCompositeOperation = 'destination-over'; g.fillStyle = doc.bg; g.fillRect(0, 0, doc.w, doc.h); g.restore(); }
}

const inside = (l: Layer, px: number, py: number) => {
  const a = -l.rot * Math.PI / 180, dx = px - l.x - l.w / 2, dy = py - l.y - l.h / 2;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= l.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= l.h / 2;
};
/** topmost visible, unlocked leaf under the point */
export function hit(list: Layer[], x: number, y: number): Layer | undefined {
  for (const l of list) {
    if (!l.visible || l.locked) continue;
    if (l.children) { const f = hit(l.children, x, y); if (f) return f; }
    else if (inside(l, x, y)) return l;
  }
}
export const leaves = (list: Layer[], id: string): Layer[] => {
  const l = find(list, id); if (!l) return [];
  const walk = (n: Layer): Layer[] => n.children ? n.children.flatMap(walk) : [n];
  return walk(l);
};
