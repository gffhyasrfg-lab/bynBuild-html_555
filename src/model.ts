export type Shape = 'rect' | 'ellipse' | 'linear';
export interface Mask { shape: Shape; inset: number; feather: number; angle: number; invert: boolean; enabled: boolean }
export interface Layer {
  id: string; type: 'fill' | 'image' | 'group'; name: string;
  visible: boolean; locked: boolean; opacity: number; blend: GlobalCompositeOperation;
  x: number; y: number; w: number; h: number; rot: number; flipX: boolean; flipY: boolean;
  color: string; asset?: string; mask?: Mask; children?: Layer[]; open?: boolean;
}
export interface Doc { name: string; w: number; h: number; bg: string | null; layers: Layer[] } // layers[0] = top

export const BLENDS: GlobalCompositeOperation[] = ['source-over','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','hard-light','soft-light','difference','exclusion','hue','saturation','color','luminosity'];
export const uid = () => Math.random().toString(36).slice(2, 10);
export const newLayer = (p: Partial<Layer>): Layer => ({ id: uid(), type: 'fill', name: '', visible: true, locked: false, opacity: 1, blend: 'source-over', x: 0, y: 0, w: 100, h: 100, rot: 0, flipX: false, flipY: false, color: '#2bb3a3', ...p });
export const newMask = (): Mask => ({ shape: 'ellipse', inset: 0, feather: 0, angle: 0, invert: false, enabled: true });

export function find(list: Layer[], id: string): Layer | undefined {
  for (const l of list) { if (l.id === id) return l; const f = l.children && find(l.children, id); if (f) return f; }
}
export const mapTree = (list: Layer[], fn: (l: Layer) => Layer): Layer[] =>
  list.map(l => fn(l.children ? { ...l, children: mapTree(l.children, fn) } : l));
export const removeIds = (list: Layer[], ids: Set<string>): Layer[] =>
  list.filter(l => !ids.has(l.id)).map(l => l.children ? { ...l, children: removeIds(l.children, ids) } : l);
/** selected layers whose ancestors are not selected, in top-to-bottom order */
export function roots(list: Layer[], ids: Set<string>): Layer[] {
  return list.flatMap(l => ids.has(l.id) ? [l] : l.children ? roots(l.children, ids) : []);
}
export function insertAt(list: Layer[], target: string, where: 'before' | 'after' | 'inside', items: Layer[]): Layer[] {
  return list.flatMap(l => {
    if (l.id === target) {
      if (where === 'inside') return [{ ...l, open: true, children: [...items, ...(l.children ?? [])] }];
      return where === 'before' ? [...items, l] : [l, ...items];
    }
    return [l.children ? { ...l, children: insertAt(l.children, target, where, items) } : l];
  });
}
export function shift(list: Layer[], id: string, dir: -1 | 1): Layer[] {
  const i = list.findIndex(l => l.id === id);
  if (i >= 0) {
    const j = i + dir; if (j < 0 || j >= list.length) return list;
    const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; return c;
  }
  return list.map(l => l.children ? { ...l, children: shift(l.children, id, dir) } : l);
}
export const clone = (l: Layer): Layer => ({ ...l, id: uid(), mask: l.mask && { ...l.mask }, children: l.children?.map(clone) });
export const moveBy = (l: Layer, dx: number, dy: number): Layer =>
  l.locked ? l : l.children ? { ...l, children: l.children.map(c => moveBy(c, dx, dy)) } : { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) };
