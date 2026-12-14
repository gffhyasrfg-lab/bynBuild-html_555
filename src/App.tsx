import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BLENDS, Doc, Layer, clone, find, insertAt, mapTree, moveBy, newLayer, newMask, removeIds, roots, shift, uid } from './model';
import { Assets, renderDoc } from './render';
import { BLEND_AR, Key, Lang, tr } from './i18n';
import { Icon } from './icons';
import { Tool, View, Workspace, clampZoom, zoomAt } from './Workspace';

const load = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

const sample = (lang: Lang): Doc => {
  const ar = lang === 'ar';
  return { name: ar ? 'تصميم تجريبي' : 'Sample design', w: 1080, h: 1080, bg: '#f2ead9', layers: [
    newLayer({ name: ar ? 'دائرة' : 'Circle', x: 290, y: 200, w: 500, h: 500, color: '#e8a33d', blend: 'multiply', mask: newMask() }),
    newLayer({ type: 'group', name: ar ? 'خلفية' : 'Backdrop', open: true, children: [
      newLayer({ name: ar ? 'شريط' : 'Band', x: 130, y: 620, w: 820, h: 250, color: '#1d6f6a' }),
      newLayer({ name: ar ? 'تدرج' : 'Fade', x: 0, y: 0, w: 1080, h: 1080, color: '#2bb3a3', opacity: 0.55, mask: { ...newMask(), shape: 'linear', angle: 270 } }),
    ] }),
  ] };
};

interface Entry { doc: Doc; label: Key }
interface Hist { list: Entry[]; at: number; key: string }

const PRESETS: [Key | string, number, number, 'social' | 'print'][] = [
  ['pPost', 1080, 1080, 'social'], ['pStory', 1080, 1920, 'social'], ['pThumb', 1280, 720, 'social'], ['pCover', 1640, 624, 'social'], ['pHeader', 1500, 500, 'social'],
  ['A5', 1748, 2480, 'print'], ['A4', 2480, 3508, 'print'], ['A3', 3508, 4961, 'print'], ['pCard', 1050, 600, 'print'],
];

function download(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const readURL = (f: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(f); });
const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function Num({ label, value, onChange, min, max }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState<string | null>(null);
  return <label className="num"><span>{label}</span><input type="number" dir="ltr" value={text ?? Math.round(value)} min={min} max={max}
    onChange={e => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n) && (min === undefined || n >= min) && (max === undefined || n <= max)) onChange(n); }}
    onBlur={() => setText(null)} /></label>;
}
function Range({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (n: number) => void }) {
  return <label className="range"><span>{label}<output dir="ltr">{Math.round(value)}{unit}</output></span><input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} /></label>;
}

function App() {
  const [lang, setLang] = useState<Lang>(load('mirsam.lang', 'ar') === 'en' ? 'en' : 'ar');
  const [theme, setTheme] = useState(load('mirsam.theme', 'dark'));
  const t = tr(lang);
  const [hist, setHist] = useState<Hist>(() => ({ list: [{ doc: sample(lang), label: 'start' }], at: 0, key: '' }));
  const doc = hist.list[hist.at].doc;
  const [assets, setAssets] = useState<Assets>({});
  const [selRaw, setSel] = useState<string[]>([]);
  const sel = selRaw.filter(id => find(doc.layers, id));
  const [tool, setTool] = useState<Tool>('move');
  const [view, setView] = useState<View>({ zoom: 0.5, x: 40, y: 40 });
  const [grid, setGrid] = useState(false), [rulers, setRulers] = useState(true), [gridSize, setGridSize] = useState(90);
  const [menu, setMenu] = useState<string | null>(null);
  const [tab, setTab] = useState<'props' | 'history'>('props');
  const [dialog, setDialog] = useState<null | 'new' | 'confirm'>(null);
  const [toast, setToast] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [drop, setDrop] = useState<{ id: string; where: 'before' | 'after' | 'inside' } | null>(null);
  const stage = useRef({ w: 0, h: 0 }), fitted = useRef(false), pending = useRef<() => void>(() => {}), dragIds = useRef<string[]>([]);
  const imgInput = useRef<HTMLInputElement>(null), projInput = useRef<HTMLInputElement>(null), assetsRef = useRef(assets); assetsRef.current = assets;

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = t('app'); store('mirsam.lang', lang); }, [lang]);
  useEffect(() => { document.documentElement.dataset.theme = theme; store('mirsam.theme', theme); }, [theme]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(''), 2600); return () => clearTimeout(id); }, [toast]);
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [dirty]);
  // a finished gesture closes the current history step
  useEffect(() => { const end = () => setHist(h => h.key ? { ...h, key: '' } : h); addEventListener('pointerup', end); addEventListener('focusout', end); return () => { removeEventListener('pointerup', end); removeEventListener('focusout', end); }; }, []);

  /** fn receives the latest document; calls sharing a key merge into one undo step */
  const commit = useCallback((fn: (d: Doc) => Doc, label: Key, key = '') => {
    setDirty(true);
    setHist(h => {
      const cur = h.list[h.at].doc, next = fn(cur);
      if (next === cur) return h;
      if (key && key === h.key) { const list = h.list.slice(0, h.at + 1); list[h.at] = { doc: next, label }; return { list, at: h.at, key }; }
      const list = [...h.list.slice(0, h.at + 1), { doc: next, label }].slice(-100);
      return { list, at: list.length - 1, key };
    });
  }, []);
  const jump = (at: number) => setHist(h => ({ ...h, at: Math.max(0, Math.min(h.list.length - 1, at)), key: '' }));
  const patch = (ids: string[], p: Partial<Layer>, key = '', label: Key = 'hChange') =>
    commit(d => ({ ...d, layers: mapTree(d.layers, l => ids.includes(l.id) ? { ...l, ...p } : l) }), label, key);

  const fit = useCallback((w: number, h: number) => {
    const s = stage.current; if (!s.w) return;
    const z = clampZoom(Math.min((s.w - 48) / w, (s.h - 48) / h));
    setView({ zoom: z, x: (s.w - w * z) / 2, y: (s.h - h * z) / 2 });
  }, []);
  const zoomBy = (k: number) => setView(v => zoomAt(v, v.zoom * k, stage.current.w / 2, stage.current.h / 2));

  const addLayer = (l: Layer) => {
    commit(d => ({ ...d, layers: sel[0] && find(d.layers, sel[0]) ? insertAt(d.layers, sel[0], 'before', [l]) : [l, ...d.layers] }), 'hAdd');
    setSel([l.id]);
  };
  const addFill = () => {
    const w = Math.round(doc.w / 2), h = Math.round(doc.h / 2);
    const colors = ['#2bb3a3', '#e8a33d', '#d9556b', '#5b7bd5', '#7a9e4a'];
    addLayer(newLayer({ name: t('color1'), x: Math.round((doc.w - w) / 2), y: Math.round((doc.h - h) / 2), w, h, color: colors[hist.list.length % colors.length] }));
  };
  const addImages = async (files: File[]) => {
    for (const f of files) {
      try {
        if (!/^image\//.test(f.type)) throw new Error('type');
        const img = await loadImg(await readURL(f)), id = uid();
        if (!img.naturalWidth) throw new Error('empty');
        setAssets(a => ({ ...a, [id]: img }));
        const k = Math.min(1, doc.w / img.naturalWidth, doc.h / img.naturalHeight);
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const l = newLayer({ type: 'image', asset: id, name: f.name.replace(/\.[^.]+$/, ''), w, h, x: Math.round((doc.w - w) / 2), y: Math.round((doc.h - h) / 2) });
        commit(d => ({ ...d, layers: [l, ...d.layers] }), 'hAdd'); setSel([l.id]);
      } catch { setToast(t('badImg')); }
    }
  };
  const del = () => { if (!sel.length) return; commit(d => ({ ...d, layers: removeIds(d.layers, new Set(sel)) }), 'hDel'); setSel([]); };
  const duplicate = () => {
    const made = roots(doc.layers, new Set(sel)).map(l => ({ src: l.id, copy: { ...moveBy(clone(l), 20, 20), name: `${l.name} ${t('copy')}` } }));
    if (!made.length) return;
    commit(d => ({ ...d, layers: made.reduce((ls, m) => insertAt(ls, m.src, 'before', [m.copy]), d.layers) }), 'hAdd');
    setSel(made.map(m => m.copy.id));
  };
  const group = () => {
    const items = roots(doc.layers, new Set(sel)); if (!items.length) return;
    const g = newLayer({ type: 'group', name: t('group1'), open: true, children: items });
    const first = items[0].id, rest = new Set(items.slice(1).map(l => l.id));
    commit(d => {
      const marked = insertAt(removeIds(d.layers, rest), first, 'before', [{ ...g, children: [] }]);
      return { ...d, layers: mapTree(removeIds(marked, new Set([first])), l => l.id === g.id ? g : l) };
    }, 'hGroup');
    setSel([g.id]);
  };
  const ungroup = () => {
    const g = sel.length === 1 ? find(doc.layers, sel[0]) : undefined; if (!g?.children) return;
    commit(d => ({ ...d, layers: removeIds(insertAt(d.layers, g.id, 'before', g.children!), new Set([g.id])) }), 'hGroup');
    setSel(g.children.map(c => c.id));
  };
  const order = (dir: -1 | 1) => { if (sel.length === 1) commit(d => ({ ...d, layers: shift(d.layers, sel[0], dir) }), 'hOrder'); };
  const moveLayers = (target: string, where: 'before' | 'after' | 'inside') => {
    const items = roots(doc.layers, new Set(dragIds.current)), ids = new Set(items.map(l => l.id));
    // never drop a layer onto itself or into its own children
    if (!items.length || items.some(i => i.id === target || (i.children && find(i.children, target)))) return;
    commit(d => ({ ...d, layers: insertAt(removeIds(d.layers, ids), target, where, items) }), 'hOrder');
  };

  const guard = (fn: () => void) => { if (dirty) { pending.current = fn; setDialog('confirm'); } else fn(); };
  const reset = (d: Doc) => { setHist({ list: [{ doc: d, label: 'start' }], at: 0, key: '' }); setSel([]); setDirty(false); setTimeout(() => fit(d.w, d.h)); };

  const saveProject = () => {
    const used: Record<string, string> = {};
    const walk = (ls: Layer[]) => ls.forEach(l => { if (l.asset && assetsRef.current[l.asset]) used[l.asset] = assetsRef.current[l.asset].src; if (l.children) walk(l.children); });
    walk(doc.layers);
    download(new Blob([JSON.stringify({ app: 'mirsam', version: 1, doc, assets: used })], { type: 'application/json' }), `${doc.name || 'mirsam'}.mirsam.json`);
    setDirty(false); setToast(t('saved'));
  };
  const openProject = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const d: Doc = j.doc;
      const okLayers = (ls: unknown): boolean => Array.isArray(ls) && ls.every(l => l && typeof l.id === 'string' && ['fill', 'image', 'group'].includes(l.type) && [l.x, l.y, l.w, l.h].every(Number.isFinite) && (l.type !== 'group' || okLayers(l.children)));
      if (j.app !== 'mirsam' || !(d.w >= 1 && d.w <= 8000 && d.h >= 1 && d.h <= 8000) || !okLayers(d.layers)) throw new Error('invalid');
      const imgs: Assets = {};
      for (const [id, src] of Object.entries<string>(j.assets ?? {})) { if (!src.startsWith('data:image/')) throw new Error('asset'); imgs[id] = await loadImg(src); }
      setAssets(imgs); reset(d);
    } catch { setToast(t('badProj')); }
  };
  const exportImage = (type: 'png' | 'jpeg' | 'webp') => {
    const c = document.createElement('canvas');
    renderDoc(c, type === 'jpeg' && !doc.bg ? { ...doc, bg: '#ffffff' } : doc, assets);
    c.toBlob(b => {
      if (!b) return;
      const ext = b.type === 'image/jpeg' ? 'jpg' : b.type.split('/')[1]; // browsers without WebP encoding return PNG
      download(b, `${doc.name || 'mirsam'}.${ext}`); setToast(t('exported'));
    }, 'image/' + type, 0.92);
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = e => {
    if (dialog) { if (e.key === 'Escape') setDialog(null); return; }
    const el = e.target as HTMLElement, mod = e.ctrlKey || e.metaKey, c = e.code;
    const typing = el.matches('input:not([type=range]):not([type=checkbox]):not([type=color]),textarea,select');
    const run = (f: () => void) => { e.preventDefault(); f(); };
    if (c === 'Escape') { setMenu(null); setDrawer(false); return; }
    if (mod && c === 'KeyS') return run(saveProject);
    if (mod && c === 'KeyO') return run(() => guard(() => projInput.current!.click()));
    if (e.altKey && c === 'KeyN') return run(() => setDialog('new'));
    if (typing) return;
    if (mod && c === 'KeyZ') return run(() => jump(hist.at + (e.shiftKey ? 1 : -1)));
    if (mod && c === 'KeyY') return run(() => jump(hist.at + 1));
    if (mod && c === 'KeyJ') return run(duplicate);
    if (mod && c === 'KeyG') return run(e.shiftKey ? ungroup : group);
    if (mod && c === 'KeyR' && !e.shiftKey) return run(() => setRulers(v => !v));
    if (mod && c === 'Quote') return run(() => setGrid(v => !v));
    if (mod && c === 'Digit0') return run(() => fit(doc.w, doc.h));
    if (mod && c === 'Digit1') return run(() => zoomBy(1 / view.zoom));
    if (mod && (c === 'Equal' || c === 'NumpadAdd')) return run(() => zoomBy(1.25));
    if (mod && (c === 'Minus' || c === 'NumpadSubtract')) return run(() => zoomBy(0.8));
    if (mod) return;
    if (c === 'KeyV') setTool('move'); else if (c === 'KeyH') setTool('hand'); else if (c === 'KeyZ') setTool('zoom');
    else if ((c === 'Delete' || c === 'Backspace') && sel.length) run(del);
    else if (c.startsWith('Arrow') && sel.length && !el.matches('input')) {
      const n = e.shiftKey ? 10 : 1, [dx, dy] = ({ ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] } as Record<string, number[]>)[c];
      const ids = roots(doc.layers, new Set(sel)).map(l => l.id);
      run(() => commit(d => ({ ...d, layers: ids.reduce((ls, id) => mapTree(ls, l => l.id === id ? moveBy(l, dx, dy) : l), d.layers) }), 'hMove', 'nudge' + ids.join()));
    }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  type Item = [Key, () => void, string?, boolean?] | null;
  const one = sel.length === 1 ? find(doc.layers, sel[0]) : undefined;
  const menus: [Key, Item[]][] = [
    ['file', [['new', () => setDialog('new'), 'Alt+N'], ['openImg', () => imgInput.current!.click()], ['openProj', () => guard(() => projInput.current!.click()), 'Ctrl+O'], ['save', saveProject, 'Ctrl+S'], null, ['expPng', () => exportImage('png')], ['expJpg', () => exportImage('jpeg')], ['expWebp', () => exportImage('webp')]]],
    ['edit', [['undo', () => jump(hist.at - 1), 'Ctrl+Z', hist.at === 0], ['redo', () => jump(hist.at + 1), 'Ctrl+Shift+Z', hist.at === hist.list.length - 1]]],
    ['layer', [['addFill', addFill], ['addImg', () => imgInput.current!.click()], null, ['dup', duplicate, 'Ctrl+J', !sel.length], ['group', group, 'Ctrl+G', !sel.length], ['ungroup', ungroup, 'Ctrl+Shift+G', !one?.children], ['up', () => order(-1), '', !one], ['down', () => order(1), '', !one], null, ['del', del, 'Delete', !sel.length]]],
    ['view', [['zin', () => zoomBy(1.25), 'Ctrl+='], ['zout', () => zoomBy(0.8), 'Ctrl+-'], ['fit', () => fit(doc.w, doc.h), 'Ctrl+0'], ['actual', () => zoomBy(1 / view.zoom), 'Ctrl+1'], null, ['grid', () => setGrid(v => !v), "Ctrl+'"], ['rulers', () => setRulers(v => !v), 'Ctrl+R'], null, ['langBtn', () => setLang(lang === 'ar' ? 'en' : 'ar')]]],
  ];
  const IconBtn = (k: Key, icon: string, fn: () => void, disabled = false) => <button type="button" className="icon-btn" title={t(k)} aria-label={t(k)} disabled={disabled} onClick={fn}><Icon n={icon} /></button>;

  const rows = (list: Layer[], depth: number, hidden: boolean): React.ReactNode => list.map(l => (
    <div key={l.id}>
      <div className={['row', sel.includes(l.id) ? 'on' : '', hidden || !l.visible ? 'dim' : '', drop?.id === l.id ? 'drop-' + drop.where : ''].join(' ')}
        style={{ paddingInlineStart: 6 + depth * 16 }} draggable
        onDragStart={e => { dragIds.current = sel.includes(l.id) ? sel : [l.id]; e.dataTransfer.setData('text/plain', l.id); e.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={e => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(), f = (e.clientY - r.top) / r.height; setDrop({ id: l.id, where: l.children && f > 0.25 && f < 0.75 ? 'inside' : f < 0.5 ? 'before' : 'after' }); }}
        onDragEnd={() => setDrop(null)} onDrop={e => { e.preventDefault(); if (drop) moveLayers(drop.id, drop.where); setDrop(null); }}
        onClick={e => setSel(s => e.ctrlKey || e.metaKey || e.shiftKey ? (s.includes(l.id) ? s.filter(x => x !== l.id) : [...s, l.id]) : [l.id])}>
        <button type="button" className="mini" title={t('show')} aria-label={t('show')} aria-pressed={l.visible} onClick={e => { e.stopPropagation(); patch([l.id], { visible: !l.visible }); }}><Icon n={l.visible ? 'eye' : 'eyeOff'} size={15} /></button>
        {l.children && <button type="button" className="mini chev" title={t('toggleGroup')} aria-label={t('toggleGroup')} aria-expanded={l.open} onClick={e => { e.stopPropagation(); patch([l.id], { open: !l.open }); }}><Icon n={l.open ? 'chevronDown' : 'chevron'} size={14} /></button>}
        <span className="thumb" style={l.type === 'fill' ? { background: l.color } : l.type === 'image' && assets[l.asset!] ? { backgroundImage: `url(${assets[l.asset!].src})` } : undefined}>{l.type === 'group' && <Icon n="folder" size={15} />}</span>
        <span className="row-name">{l.name}</span>
        {l.mask && <span className="tag" title={t('mask')}><Icon n="mask" size={14} /></span>}
        <button type="button" className={'mini' + (l.locked ? ' lit' : ' faint')} title={t('lock')} aria-label={t('lock')} aria-pressed={l.locked} onClick={e => { e.stopPropagation(); patch([l.id], { locked: !l.locked }); }}><Icon n={l.locked ? 'lock' : 'unlock'} size={14} /></button>
      </div>
      {l.children && l.open && rows(l.children, depth + 1, hidden || !l.visible)}
    </div>
  ));

  const props = () => {
    if (sel.length > 1) return <p className="hint">{sel.length} {t('multi')}</p>;
    const l = one;
    if (!l) return <div className="fields">
      <h3>{t('docProps')}</h3>
      <label className="field"><span>{t('name')}</span><input value={doc.name} onChange={e => { const name = e.target.value; commit(d => ({ ...d, name }), 'hDoc', 'docname'); }} /></label>
      <div className="pair">
        <Num label={t('width')} value={doc.w} min={1} max={8000} onChange={n => commit(d => ({ ...d, w: Math.round(n) }), 'hDoc', 'docw')} />
        <Num label={t('height')} value={doc.h} min={1} max={8000} onChange={n => commit(d => ({ ...d, h: Math.round(n) }), 'hDoc', 'doch')} />
      </div>
      <label className="check"><input type="checkbox" checked={!doc.bg} onChange={e => { const bg = e.target.checked ? null : '#ffffff'; commit(d => ({ ...d, bg }), 'hDoc'); }} />{t('transparent')}</label>
      {doc.bg && <label className="field inline"><span>{t('bg')}</span><input type="color" value={doc.bg} onChange={e => { const bg = e.target.value; commit(d => ({ ...d, bg }), 'hDoc', 'bg'); }} /></label>}
      <Num label={t('gridSize')} value={gridSize} min={2} max={1000} onChange={setGridSize} />
    </div>;
    const set = (p: Partial<Layer>, k: string) => patch([l.id], p, l.id + k);
    const m = l.mask;
    const setMask = (p: object, k: string) => patch([l.id], { mask: { ...m!, ...p } }, l.id + 'mask' + k, 'hMask');
    return <div className="fields">
      <label className="field"><span>{t('name')}</span><input value={l.name} onChange={e => set({ name: e.target.value }, 'name')} /></label>
      <Range label={t('opacity')} value={l.opacity * 100} min={0} max={100} unit="%" onChange={n => set({ opacity: n / 100 }, 'op')} />
      <label className="field"><span>{t('blend')}</span><select value={l.blend} onChange={e => patch([l.id], { blend: e.target.value as GlobalCompositeOperation })}>
        {BLENDS.map((b, i) => <option key={b} value={b}>{lang === 'ar' ? BLEND_AR[i] : b === 'source-over' ? 'normal' : b}</option>)}</select></label>
      {!l.children && <fieldset disabled={l.locked}>
        {l.type === 'fill' && <label className="field inline"><span>{t('color')}</span><input type="color" value={l.color} onChange={e => set({ color: e.target.value }, 'color')} /></label>}
        <div className="pair">
          <Num label="X" value={l.x} onChange={n => set({ x: n }, 'x')} /><Num label="Y" value={l.y} onChange={n => set({ y: n }, 'y')} />
          <Num label={t('width')} value={l.w} min={1} max={16000} onChange={n => set({ w: n }, 'w')} /><Num label={t('height')} value={l.h} min={1} max={16000} onChange={n => set({ h: n }, 'h')} />
        </div>
        <Range label={t('rot')} value={l.rot} min={-180} max={180} unit="°" onChange={n => set({ rot: n }, 'rot')} />
        <div className="pair">
          <button type="button" className="btn" aria-pressed={l.flipX} onClick={() => patch([l.id], { flipX: !l.flipX })}>{t('flipH')}</button>
          <button type="button" className="btn" aria-pressed={l.flipY} onClick={() => patch([l.id], { flipY: !l.flipY })}>{t('flipV')}</button>
        </div>
      </fieldset>}
      <h3>{t('mask')}</h3>
      {!m ? <button type="button" className="btn" onClick={() => patch([l.id], { mask: newMask() }, '', 'hMask')}>{t('addMask')}</button> : <>
        <label className="check"><input type="checkbox" checked={m.enabled} onChange={e => setMask({ enabled: e.target.checked }, 'on' + Date.now())} />{t('maskOn')}</label>
        <label className="field"><span>{t('shape')}</span><select value={m.shape} onChange={e => setMask({ shape: e.target.value }, 'shape' + Date.now())}>
          {(['rect', 'ellipse', 'linear'] as const).map(s => <option key={s} value={s}>{t(s)}</option>)}</select></label>
        <Range label={t('inset')} value={m.inset} min={0} max={90} unit="%" onChange={n => setMask({ inset: n }, 'inset')} />
        {m.shape === 'linear' ? <Range label={t('angle')} value={m.angle} min={0} max={360} unit="°" onChange={n => setMask({ angle: n }, 'angle')} />
          : <Range label={t('feather')} value={m.feather} min={0} max={100} unit="%" onChange={n => setMask({ feather: n }, 'feather')} />}
        <label className="check"><input type="checkbox" checked={m.invert} onChange={e => setMask({ invert: e.target.checked }, 'inv' + Date.now())} />{t('invert')}</label>
        <button type="button" className="btn" onClick={() => patch([l.id], { mask: undefined }, '', 'hMask')}>{t('delMask')}</button>
      </>}
    </div>;
  };

  return (
    <div className="app">
      <header className="menubar">
        <strong className="brand"><i aria-hidden="true" />{t('app')}</strong>
        <nav>{menus.map(([name, items]) => (
          <div className="menu" key={name}>
            <button type="button" aria-expanded={menu === name} onClick={() => setMenu(menu === name ? null : name)} onPointerEnter={e => { if (menu && e.pointerType === 'mouse') setMenu(name); }}>{t(name)}</button>
            {menu === name && <div className="dropdown" role="menu">{items.map((it, i) => it ? (
              <button type="button" role="menuitem" key={it[0]} disabled={it[3]} onClick={() => { setMenu(null); it[1](); }}><span>{t(it[0])}</span><kbd dir="ltr">{it[2]}</kbd></button>
            ) : <hr key={i} />)}</div>}
          </div>))}</nav>
        <span className="spacer" />
        {IconBtn('undo', 'undo', () => jump(hist.at - 1), hist.at === 0)}
        {IconBtn('redo', 'redo', () => jump(hist.at + 1), hist.at === hist.list.length - 1)}
        {IconBtn('theme', 'sun', () => setTheme(theme === 'dark' ? 'light' : 'dark'))}
        <button type="button" className="btn lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{t('langBtn')}</button>
        <span className="drawer-btn">{IconBtn('panels', 'panel', () => setDrawer(v => !v))}</span>
      </header>
      {menu && <div className="backdrop" onPointerDown={() => setMenu(null)} />}
      <aside className="toolbar" aria-label="tools">
        {(['move', 'hand', 'zoom'] as Tool[]).map(k => <button type="button" key={k} className="tool" title={`${t(k)} (${k === 'move' ? 'V' : k === 'hand' ? 'H' : 'Z'})`} aria-label={t(k)} aria-pressed={tool === k} onClick={() => setTool(k)}><Icon n={k} size={20} /></button>)}
      </aside>
      <main>
        <Workspace doc={doc} assets={assets} sel={sel} tool={tool} view={view} grid={grid} gridSize={gridSize} rulers={rulers} theme={theme}
          setView={setView} setSize={(w, h) => { stage.current = { w, h }; if (!fitted.current && w) { fitted.current = true; fit(doc.w, doc.h); } }}
          onSelect={(id, add) => setSel(s => !id ? (add ? s : []) : add ? (s.includes(id) ? s.filter(x => x !== id) : [...s, id]) : [id])}
          onDrag={(d, key) => commit(() => d, 'hMove', key)} onDrop={addImages} />
        <footer className="status"><span dir="ltr">{doc.w} × {doc.h} px</span><span className="status-name">{doc.name}</span>
          <span className="zoom" dir="ltr">{IconBtn('zout', 'minus', () => zoomBy(0.8))}<button type="button" className="btn" title={t('fit')} onClick={() => fit(doc.w, doc.h)}>{Math.round(view.zoom * 100)}%</button>{IconBtn('zin', 'plus', () => zoomBy(1.25))}</span>
        </footer>
      </main>
      <aside className={'panels' + (drawer ? ' open' : '')}>
        <section className="panel top">
          <div className="tabs" role="tablist">{(['props', 'history'] as const).map(k => <button type="button" role="tab" key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{t(k)}</button>)}</div>
          <div className="panel-body">{tab === 'props' ? props() : <ol className="history">{hist.list.map((h, i) => <li key={i}><button type="button" className={i === hist.at ? 'on' : i > hist.at ? 'dim' : ''} onClick={() => jump(i)}>{t(h.label)}</button></li>)}</ol>}</div>
        </section>
        <section className="panel bottom">
          <h2>{t('layers')}</h2>
          <div className="panel-body layers" onClick={e => { if (e.target === e.currentTarget) setSel([]); }}>{doc.layers.length ? rows(doc.layers, 0, false) : <p className="hint">{t('empty')}</p>}</div>
          <div className="layer-actions">
            {IconBtn('addFill', 'plus', addFill)}{IconBtn('addImg', 'image', () => imgInput.current!.click())}{IconBtn('group', 'folder', group, !sel.length)}
            {IconBtn('dup', 'dup', duplicate, !sel.length)}{IconBtn('up', 'up', () => order(-1), !one)}{IconBtn('down', 'down', () => order(1), !one)}{IconBtn('del', 'trash', del, !sel.length)}
          </div>
        </section>
      </aside>
      <input ref={imgInput} type="file" accept="image/*" multiple hidden onChange={e => { addImages([...e.target.files!]); e.target.value = ''; }} />
      <input ref={projInput} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) openProject(f); e.target.value = ''; }} />
      {dialog && <div className="modal" onPointerDown={e => { if (e.target === e.currentTarget) setDialog(null); }}>
        <div className="dialog" role="dialog" aria-modal="true">
          {dialog === 'confirm' ? <>
            <p>{t('replace')}</p>
            <div className="actions"><button type="button" className="btn" onClick={() => setDialog(null)}>{t('cancel')}</button><button type="button" className="btn primary" onClick={() => { setDialog(null); setDirty(false); pending.current(); }}>{t('go')}</button></div>
          </> : <NewDialog t={t} onCancel={() => setDialog(null)} onCreate={(w, h) => { const make = () => reset({ name: t('untitled'), w, h, bg: '#ffffff', layers: [] }); setDialog(null); if (dirty) { pending.current = make; setTimeout(() => setDialog('confirm')); } else make(); }} />}
        </div>
      </div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function NewDialog({ t, onCreate, onCancel }: { t: (k: Key) => string; onCreate: (w: number, h: number) => void; onCancel: () => void }) {
  const [w, setW] = useState(1080), [h, setH] = useState(1080);
  return <>
    <h2>{t('new')}</h2>
    {(['social', 'print'] as const).map(cat => <div key={cat}><h3>{t(cat)}</h3><div className="presets">
      {PRESETS.filter(p => p[3] === cat).map(([k, pw, ph]) => <button type="button" key={k} className="preset" aria-pressed={w === pw && h === ph} onClick={() => { setW(pw); setH(ph); }}>
        <span>{k.startsWith('p') ? t(k as Key) : k}</span><small dir="ltr">{pw}×{ph}</small></button>)}
    </div></div>)}
    <h3>{t('custom')}</h3>
    <div className="pair"><Num label={t('width')} value={w} min={1} max={8000} onChange={setW} /><Num label={t('height')} value={h} min={1} max={8000} onChange={setH} /></div>
    <div className="actions"><button type="button" className="btn" onClick={onCancel}>{t('cancel')}</button><button type="button" className="btn primary" onClick={() => onCreate(Math.round(w), Math.round(h))}>{t('create')}</button></div>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
