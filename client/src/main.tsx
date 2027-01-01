import '@fontsource/b612/400.css'; import '@fontsource/b612/700.css'; import '@fontsource/b612-mono/400.css'; import '@fontsource/b612-mono/700.css';
import './styles.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Header, Link, Message, Page, Toasts } from './ui.tsx';

const Home = lazy(() => import('./pages/home.tsx').then((m) => ({ default: m.Home })));
const Play = lazy(() => import('./pages/play.tsx').then((m) => ({ default: m.Play })));

function App() {
  const [path, set] = useState(location.pathname);
  useEffect(() => { const f = () => set(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const play = /^\/play\/([a-z][a-z0-9_]{1,40})$/.exec(path)?.[1];
  return <><Suspense fallback={<div className="blank" />}>{path === '/' ? <Home /> : play ? <Play id={play} key={play} /> : <><Header /><Page><Message title="There’s nothing at this address"><Link to="/" className="button primary">See all simulations</Link></Message></Page></>}</Suspense><Toasts /></>;
}
createRoot(document.getElementById('root')!).render(<App />);
