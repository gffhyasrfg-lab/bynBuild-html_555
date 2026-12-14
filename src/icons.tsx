const P: Record<string, string> = {
  move: 'M12 2v20M2 12h20M12 2 9 5m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3M22 12l-3-3m3 3-3 3',
  hand: 'M7 12V6a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v7V5a1.5 1.5 0 0 1 3 0v7V8a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7c-3 0-4.500-2-7-6.500-1-2 1.500-3 3-.5z',
  zoom: 'M10.5 3a7.5 7.5 0 1 1 0 15a7.5 7.5 0 0 1 0-15M16 16l5 5M7.500 10.500h6M10.500 7.500v6',
  eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12M12 9.500a2.500 2.500 0 1 1 0 5a2.500 2.500 0 0 1 0-5',
  eyeOff: 'M3 3l18 18M6 7.500C3.500 9.500 2 12 2 12s4 6 10 6c1.500 0 3-.4 4.200-1M10 6.200A9 9 0 0 1 12 6c6 0 10 6 10 6s-.9 1.400-2.500 2.900',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', unlock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200',
  folder: 'M3 6h6l2 2h10v11H3z', chevron: 'M9 6l6 6-6 6', chevronDown: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 8.500v.1', dup: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6', redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
  sun: 'M12 8a4 4 0 1 1 0 8a4 4 0 0 1 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  panel: 'M4 4h16v16H4zM14 4v16', mask: 'M4 5h16v14H4zM12 8a4 4 0 1 1 0 8a4 4 0 0 1 0-8',
};
export const Icon = ({ n, size = 18 }: { n: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);
