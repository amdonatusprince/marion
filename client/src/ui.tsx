import { clockLabel } from '../../shared/scenario.ts';
import { useEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';

const PATHS = {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
  pause: 'M8 5v14M16 5v14', play: 'M7 4.5v15l12-7.5z', close: 'M5 5l14 14M19 5L5 19', right: 'M9 5l7 7-7 7', send: 'M4 12h15M13 6l6 6-6 6',
  sound: 'M4 9v6h4l5 4V5L8 9zM17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', check: 'M4 12.5l5 5L20 6.5', back: 'M15 5l-7 7 7 7', eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

type Look = 'primary' | 'quiet' | 'plain';
export const Button = ({ look = 'quiet', icon, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; icon?: IconName }) => (
  <button type="button" className={`button ${look} ${className}`} {...rest}>{icon && <Icon name={icon} />}{children}</button>
);
export const IconButton = ({ icon, label, className = 'button icon', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) => (
  <button type="button" className={className} aria-label={label} title={label} {...rest}><Icon name={icon} /></button>
);

export function go(to: string) { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')); scrollTo(0, 0); }
export const Link = ({ to, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
  <a href={to} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(to); }} {...rest} />
);

let push: (text: string) => void = () => {};
export const toast = (text: string) => push(text);
export function Toasts() {
  const [list, set] = useState<{ id: number; text: string }[]>([]); const n = useRef(0);
  useEffect(() => { push = (text) => { const id = ++n.current; set((l) => [...l.slice(-2), { id, text }]); setTimeout(() => set((l) => l.filter((x) => x.id !== id)), 6000); }; }, []);
  return <div className="toasts" role="status">{list.map((t) => <div key={t.id} className="toast"><span>{t.text}</span><IconButton icon="close" label="Dismiss" onClick={() => set((l) => l.filter((x) => x.id !== t.id))} /></div>)}</div>;
}

export const Header = ({ children }: { children?: ReactNode }) => <header className="top"><Link to="/" className="brand"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 21V4l9 9 9-9v17" /></svg>Marion</Link>{children}</header>;

/** The simulation's own clock. */
export function Digits({ start, minute }: { start: number; minute: number }) {
  const [h, m] = clockLabel(start, minute).split(' ')[0].split(':');
  return <span aria-hidden="true">{h}<i>:</i>{m}<small><i>:</i>{String(Math.floor((minute % 1) * 60 + 1e-6)).padStart(2, '0')}</small></span>;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const Page = ({ children }: { children: ReactNode }) => <main className="page">{children}</main>;
export const Message = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => <div className="message"><h1>{title}</h1>{text && <p>{text}</p>}{children}</div>;
