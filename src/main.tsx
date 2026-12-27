import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './design/index.css';
import './style.css';
import Gallery, { recordRecent } from './Gallery';
import { tools, type ToolId } from './registry';

const Editor = lazy(() => import('./Editor'));
const ExportStudio = lazy(() => import('./ExportStudio'));
const DesignShowcase = lazy(() => import('./components/DesignShowcase'));

const redirected = new URLSearchParams(location.search).get('kairo_route');
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const legacyPath = location.pathname.startsWith(base + '/tools/')
  ? location.pathname.slice(base.length)
  : null;
const oldRoute = redirected || legacyPath;
if (oldRoute && /^\/tools\/[a-z]+\/?$/i.test(oldRoute)) {
  history.replaceState({}, '', `${import.meta.env.BASE_URL}#${oldRoute}`);
}

type Route =
  | { kind: 'home' }
  | { kind: 'design-system' }
  | { kind: 'tool'; toolId: ToolId; exporting: boolean }
  | { kind: 'project'; projectId: string; sceneId?: string; exporting: boolean }
  | { kind: 'not-found' };

function resolve(): Route {
  const path = location.hash.slice(1) || '/';
  if (path === '/' || path === '') return { kind: 'home' };
  if (path === '/design-system') return { kind: 'design-system' };

  const toolMatch = path.match(/^\/tools\/([^/]+)(\/export)?\/?$/);
  if (toolMatch) {
    const id = tools.find((t) => t.id.toLowerCase() === toolMatch[1].toLowerCase())?.id;
    return id ? { kind: 'tool', toolId: id, exporting: Boolean(toolMatch[2]) } : { kind: 'not-found' };
  }

  const projExport = path.match(/^\/projects\/([^/]+)\/export\/?$/);
  if (projExport) {
    return { kind: 'project', projectId: projExport[1], exporting: true };
  }

  const projMatch = path.match(/^\/projects\/([^/]+)(?:\/scenes\/([^/]+))?\/?$/);
  if (projMatch) {
    return { kind: 'project', projectId: projMatch[1], sceneId: projMatch[2], exporting: false };
  }

  return { kind: 'not-found' };
}

function App() {
  const [route, setRoute] = useState<Route>(resolve);

  useEffect(() => {
    const onPop = () => setRoute(resolve());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  const navigate = (path: string) => {
    history.pushState({}, '', path);
    const next = resolve();
    setRoute(next);
    if (next.kind === 'tool') recordRecent(next.toolId);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (route.kind === 'tool') recordRecent(route.toolId);
  }, [route]);

  if (route.kind === 'not-found') {
    return (
      <div className="editor-loading">
        <span>Page not found.</span>
        <button type="button" className="ui-btn" onClick={() => navigate(import.meta.env.BASE_URL)}>
          Back to Discover
        </button>
      </div>
    );
  }

  if (route.kind === 'home') return <Gallery navigate={navigate} />;

  if (route.kind === 'design-system') {
    return (
      <Suspense fallback={<div className="editor-loading">Loading design system…</div>}>
        <DesignShowcase navigate={navigate} />
      </Suspense>
    );
  }

  if (route.kind === 'project') {
    return (
      <Suspense fallback={<div className="editor-loading">Opening project…</div>}>
        {route.exporting ? (
          <ExportStudio projectId={route.projectId} navigate={navigate} />
        ) : (
          <Editor
            key={route.projectId}
            projectId={route.projectId}
            initialSceneId={route.sceneId}
            navigate={navigate}
          />
        )}
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<div className="editor-loading">Opening engine…</div>}>
      {route.exporting ? (
        <ExportStudio toolId={route.toolId} navigate={navigate} />
      ) : (
        <Editor key={route.toolId} toolId={route.toolId} navigate={navigate} />
      )}
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
