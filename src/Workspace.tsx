import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Doc, Layer, find, mapTree, moveBy } from './model';
import { Assets, hit, leaves, renderDoc } from './render';

export interface View { zoom: number; x: number; y: number }
export type Tool = 'move' | 'hand' | 'zoom';
export const clampZoom = (z: number) => Math.min(32, Math.max(0.02, z));
export const zoomAt = (v: View, z: number, px: number, py: number): View => {
  const n = clampZoom(z); return { zoom: n, x: px - (px - v.x) * n / v.zoom, y: py - (py - v.y) * n / v.zoom };
};

interface Props {
  doc: Doc; assets: Assets; sel: string[]; tool: Tool; view: View; grid: boolean; gridSize: number; rulers: boolean; theme: string;
  setView: (f: (v: View) => View) => void; setSize: (w: number, h: number) => void;
  onSelect: (id: string | null, add: boolean) => void; onDrag: (d: Doc, key: string) => void; onDrop: (files: File[]) => void;
}

export function Workspace(p: Props) {
  const host = useRef<HTMLDivElement>(null), screen = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), side = useRef<HTMLCanvasElement>(null);
  const art = useRef(document.createElement('canvas'));
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [space, setSpace] = useState(false);
  const [rendered, setRendered] = useState(0);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<null | { mode: 'pan' | 'move'; sx: number; sy: number; view: View; doc: Doc; ids: string[]; key: string }>(null);
  const cursorMark = useRef<{ x: number; y: number } | null>(null);
  const latest = useRef(p); latest.current = p;

  useEffect(() => {
    const ro = new ResizeObserver(() => { const r = host.current!.getBoundingClientRect(); setSize({ w: r.width, h: r.height }); latest.current.setSize(r.width, r.height); });
    ro.observe(host.current!); return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('input,select,textarea,button')) return;
      e.preventDefault(); setSpace(e.type === 'keydown');
    };
    const blur = () => setSpace(false);
    addEventListener('keydown', k); addEventListener('keyup', k); addEventListener('blur', blur);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = host.current!.getBoundingClientRect(), unit = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) latest.current.setView(v => zoomAt(v, v.zoom * Math.exp(-Math.max(-50, Math.min(50, e.deltaY * unit)) * 0.01), e.clientX - r.left, e.clientY - r.top));
      else latest.current.setView(v => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX) * unit, y: v.y - (e.shiftKey ? 0 : e.deltaY) * unit }));
    };
    const el = host.current!; el.addEventListener('wheel', wheel, { passive: false });
    return () => { removeEventListener('keydown', k); removeEventListener('keyup', k); removeEventListener('blur', blur); el.removeEventListener('wheel', wheel); };
  }, []);

  useLayoutEffect(() => { renderDoc(art.current, p.doc, p.assets); setRendered(n => n + 1); }, [p.doc, p.assets]);

  const paintRulers = () => {
    const dpr = devicePixelRatio || 1, css = getComputedStyle(host.current!);
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => s * p.view.zoom >= 55) ?? 10000;
    for (const [ref, horiz] of [[top, true], [side, false]] as const) {
      const c = ref.current; if (!c) continue;
      const len = horiz ? size.w : size.h, W = horiz ? len : 20, H = horiz ? 20 : len;
      c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
      const g = c.getContext('2d')!; g.scale(dpr, dpr);
      g.strokeStyle = g.fillStyle = css.getPropertyValue('--muted'); g.font = '9px system-ui, sans-serif'; g.lineWidth = 1;
      const off = horiz ? p.view.x : p.view.y, z = p.view.zoom;
      g.beginPath();
      for (let i = Math.floor(-off / z / (step / 5)); i * (step / 5) * z + off <= len; i++) {
        const v = i * step / 5, at = Math.round(v * z + off) + 0.5, t = i % 5 === 0 ? 10 : 4;
        if (horiz) { g.moveTo(at, 20); g.lineTo(at, 20 - t); } else { g.moveTo(20, at); g.lineTo(20 - t, at); }
        if (i % 5 === 0) {
          if (horiz) g.fillText(String(Math.round(v)), at + 3, 9);
          else { g.save(); g.translate(9, at - 3); g.rotate(-Math.PI / 2); g.fillText(String(Math.round(v)), 0, 0); g.restore(); }
        }
      }
      g.stroke();
      const m = cursorMark.current;
      if (m) { g.strokeStyle = css.getPropertyValue('--accent'); g.beginPath(); const a = (horiz ? m.x : m.y) + 0.5; if (horiz) { g.moveTo(a, 0); g.lineTo(a, 20); } else { g.moveTo(0, a); g.lineTo(20, a); } g.stroke(); }
    }
  };

  useLayoutEffect(() => {
    const c = screen.current!, dpr = devicePixelRatio || 1;
    if (!size.w) return;
    c.width = size.w * dpr; c.height = size.h * dpr;
    const g = c.getContext('2d')!, { zoom, x, y } = p.view, css = getComputedStyle(host.current!);
    g.scale(dpr, dpr);
    const W = p.doc.w * zoom, H = p.doc.h * zoom;
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.fillStyle = '#fff'; g.fillRect(x, y, W, H); g.restore();
    g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip();
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(size.w, x + W), y1 = Math.min(size.h, y + H);
    g.fillStyle = '#ccd1d1';
    for (let j = Math.floor((y0 - y) / 10); y + j * 10 < y1; j++)
      for (let i = Math.floor((x0 - x) / 10); x + i * 10 < x1; i++) if ((i + j) & 1) g.fillRect(x + i * 10, y + j * 10, 10, 10);
    g.imageSmoothingEnabled = zoom < 4;
    g.drawImage(art.current, x, y, W, H);
    if (p.grid && p.gridSize * zoom >= 4) {
      g.beginPath();
      for (let v = p.gridSize; v < p.doc.w; v += p.gridSize) { const at = Math.round(x + v * zoom) + 0.5; g.moveTo(at, y); g.lineTo(at, y + H); }
      for (let v = p.gridSize; v < p.doc.h; v += p.gridSize) { const at = Math.round(y + v * zoom) + 0.5; g.moveTo(x, at); g.lineTo(x + W, at); }
      g.strokeStyle = 'rgba(30,140,160,.5)'; g.lineWidth = 1; g.stroke();
    }
    g.restore();
    g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 1.5;
    for (const id of p.sel) for (const l of leaves(p.doc.layers, id)) {
      g.save(); g.translate(x + (l.x + l.w / 2) * zoom, y + (l.y + l.h / 2) * zoom); g.rotate(l.rot * Math.PI / 180);
      g.strokeRect(-l.w * zoom / 2, -l.h * zoom / 2, l.w * zoom, l.h * zoom); g.restore();
    }
    paintRulers();
  }, [rendered, p.view, p.sel, p.grid, p.gridSize, p.rulers, p.theme, size]);

  const local = (e: React.PointerEvent) => { const r = host.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const down = (e: React.PointerEvent) => {
    (document.activeElement as HTMLElement | null)?.blur();
    host.current!.setPointerCapture(e.pointerId);
    const at = local(e); pts.current.set(e.pointerId, at);
    if (pts.current.size > 1) { drag.current = null; return; }
    const base = { sx: at.x, sy: at.y, view: p.view, doc: p.doc, ids: [] as string[], key: 'drag' + Date.now() };
    if (p.tool === 'hand' || space || e.button === 1) { drag.current = { ...base, mode: 'pan' }; return; }
    if (e.button !== 0) return;
    if (p.tool === 'zoom') { p.setView(v => zoomAt(v, v.zoom * (e.altKey ? 1 / 1.5 : 1.5), at.x, at.y)); return; }
    const dx = (at.x - p.view.x) / p.view.zoom, dy = (at.y - p.view.y) / p.view.zoom;
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    // pressing inside the current selection drags it, so groups move as one
    const onSel = p.sel.some(id => hit(leaves(p.doc.layers, id), dx, dy));
    const found = hit(p.doc.layers, dx, dy);
    let ids = p.sel;
    if (add) { p.onSelect(found?.id ?? null, true); return; }
    if (!onSel) { p.onSelect(found?.id ?? null, false); ids = found ? [found.id] : []; }
    drag.current = { ...base, mode: 'move', ids };
  };

  const moveEv = (e: React.PointerEvent) => {
    const at = local(e), prev = pts.current.get(e.pointerId);
    cursorMark.current = at; if (p.rulers) paintRulers();
    if (!prev) return;
    if (pts.current.size === 2) { // pinch
      const other = [...pts.current].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(at.x - other.x, at.y - other.y);
      const cx = (at.x + other.x) / 2, cy = (at.y + other.y) / 2;
      p.setView(v => { const z = zoomAt(v, v.zoom * (d0 ? d1 / d0 : 1), cx, cy); return { ...z, x: z.x + (at.x - prev.x) / 2, y: z.y + (at.y - prev.y) / 2 }; });
      pts.current.set(e.pointerId, at); return;
    }
    pts.current.set(e.pointerId, at);
    const d = drag.current; if (!d) return;
    const mx = at.x - d.sx, my = at.y - d.sy;
    if (d.mode === 'pan') p.setView(() => ({ ...d.view, x: d.view.x + mx, y: d.view.y + my }));
    else if (d.ids.length && Math.hypot(mx, my) > 2) {
      const set = new Set(d.ids.filter(id => find(d.doc.layers, id)));
      const layers = mapTreeTopDown(d.doc.layers, set, l => moveBy(l, mx / d.view.zoom, my / d.view.zoom));
      p.onDrag({ ...d.doc, layers }, d.key);
    }
  };
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId); drag.current = null; };

  const cursor = space || p.tool === 'hand' ? 'grab' : p.tool === 'zoom' ? 'zoom-in' : 'default';
  return (
    <div className={'workspace' + (p.rulers ? ' with-rulers' : '')} dir="ltr">
      {p.rulers && <><div className="ruler-corner" /><canvas className="ruler-top" ref={top} /><canvas className="ruler-side" ref={side} /></>}
      <div className="stage" ref={host} style={{ cursor }} onPointerDown={down} onPointerMove={moveEv} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => { cursorMark.current = null; if (p.rulers) paintRulers(); }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); p.onDrop([...e.dataTransfer.files]); }}>
        <canvas ref={screen} aria-label="canvas" />
      </div>
    </div>
  );
}
function mapTreeTopDown(list: Layer[], ids: Set<string>, fn: (l: Layer) => Layer): Layer[] {
  return list.map(l => ids.has(l.id) ? fn(l) : l.children ? { ...l, children: mapTreeTopDown(l.children, ids, fn) } : l);
}
