import '@fontsource/b612/400.css'; import '@fontsource/b612/700.css'; import '@fontsource/b612-mono/400.css'; import '@fontsource/b612-mono/700.css';
import './styles.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { acceptLink } from './api.ts';
import { Header, Link, Message, Toasts } from './ui.tsx';

const Home = lazy(() => import('./pages/home.tsx').then((m) => ({ default: m.Home })));
const ReportPage = lazy(() => import('./pages/report.tsx').then((m) => ({ default: m.ReportPage })));
const Play = lazy(() => import('./pages/play.tsx').then((m) => ({ default: m.Play })));

function App() {
  const [path, set] = useState(location.pathname);
  useEffect(() => { const f = () => set(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const play = /^\/play\/([a-z][a-z0-9_]{1,40})$/.exec(path)?.[1];
  const report = /^\/report(?:\/(r_[a-f0-9]{16}))?$/.exec(path);
  return <><Suspense fallback={<div className="blank" />}>{path === '/' ? <Home /> : report ? <ReportPage id={report[1]} key={path} /> : play ? <Play id={play} key={play} /> : <main className="lost"><img src="/pictures/john_s_mccain.jpg" alt="" width={1400} height={875} /><Header /><Message title="There’s nothing at this address"><Link to="/" className="button primary">See all simulations</Link></Message></main>}</Suspense><Toasts /></>;
}
acceptLink();
createRoot(document.getElementById('root')!).render(<App />);
