import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './design/index.css';
import './style.css';
import './features.css';
import Gallery, { recordRecent } from './Gallery';
import { tools, type ToolId } from './registry';
import { KAIRO_PRESETS, instantiatePresetScene } from './presets/kairoPresets';
import { createProject } from './projectModel';
import { persistProject } from './projectStore';

const Editor = lazy(() => import('./Editor'));
const ExportStudio = lazy(() => import('./ExportStudio'));
const DesignShowcase = lazy(() => import('./components/DesignShowcase'));
const CreditsPage = lazy(() => import('./components/CreditsPage'));
const PosterMotion = lazy(() => import('./tools/PosterMotion'));
const LogoMotion = lazy(() => import('./tools/LogoMotion'));
const TypeClock = lazy(() => import('./tools/TypeClock'));
const LaunchTimer = lazy(() => import('./tools/LaunchTimer'));

const redirected = new URLSearchParams(location.search).get('kairo_route');
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const legacyPath = location.pathname.startsWith(base + '/tools/')
  ? location.pathname.slice(base.length)
  : null;
const oldRoute = redirected || legacyPath;
if (oldRoute && /^\/tools\/[a-z-]+\/?$/i.test(oldRoute)) {
  history.replaceState({}, '', `${import.meta.env.BASE_URL}#${oldRoute}`);
}

type FocusedToolId = 'poster-motion' | 'logo-motion' | 'type-clock' | 'launch-timer';

type Route =
  | { kind: 'home' }
  | { kind: 'design-system' }
  | { kind: 'credits' }
  | { kind: 'focused'; id: FocusedToolId }
  | { kind: 'preset'; presetId: string }
  | { kind: 'tool'; toolId: ToolId; exporting: boolean }
  | { kind: 'project'; projectId: string; sceneId?: string; exporting: boolean }
  | { kind: 'not-found' };

const FOCUSED_SET = new Set<string>(['poster-motion', 'logo-motion', 'type-clock', 'launch-timer']);

function resolve(): Route {
  const rawHash = location.hash.slice(1) || '/';
  const path = rawHash.split('?')[0];
  if (path === '/' || path === '') return { kind: 'home' };
  if (path === '/design-system') return { kind: 'design-system' };
  if (path === '/credits') return { kind: 'credits' };

  const presetMatch = path.match(/^\/presets\/([^/]+)\/?$/);
  if (presetMatch) return { kind: 'preset', presetId: presetMatch[1] };

  const focusedMatch = path.match(/^\/tools\/(poster-motion|logo-motion|type-clock|launch-timer)\/?$/i);
  if (focusedMatch && FOCUSED_SET.has(focusedMatch[1].toLowerCase())) {
    return { kind: 'focused', id: focusedMatch[1].toLowerCase() as FocusedToolId };
  }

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

function PresetLoader({ presetId, navigate }: { presetId: string; navigate: (path: string) => void }) {
  useEffect(() => {
    const preset = KAIRO_PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      navigate(import.meta.env.BASE_URL);
      return;
    }
    const proj = createProject('TYPE', { name: preset.name, width: preset.width, height: preset.height });
    const scene = instantiatePresetScene(preset);
    proj.scenes = [scene];
    proj.activeSceneId = scene.id;
    persistProject(proj)
      .then(() => {
        navigate(`${import.meta.env.BASE_URL}#/projects/${proj.id}/scenes/${scene.id}`);
      })
      .catch(() => navigate(import.meta.env.BASE_URL));
  }, [presetId, navigate]);

  return <div className="editor-loading">Opening preset…</div>;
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

  if (route.kind === 'credits') {
    return (
      <Suspense fallback={<div className="editor-loading">Loading credits…</div>}>
        <CreditsPage navigate={navigate} />
      </Suspense>
    );
  }

  if (route.kind === 'preset') {
    return <PresetLoader presetId={route.presetId} navigate={navigate} />;
  }

  if (route.kind === 'focused') {
    return (
      <Suspense fallback={<div className="editor-loading">Opening tool…</div>}>
        {route.id === 'poster-motion' && <PosterMotion navigate={navigate} />}
        {route.id === 'logo-motion' && <LogoMotion navigate={navigate} />}
        {route.id === 'type-clock' && <TypeClock navigate={navigate} />}
        {route.id === 'launch-timer' && <LaunchTimer navigate={navigate} />}
      </Suspense>
    );
  }

  if (route.kind === 'project') {
    return (
      <Suspense fallback={<div className="editor-loading">Opening project…</div>}>
        {route.exporting ? (
          <ExportStudio key={`exp-${route.projectId}`} projectId={route.projectId} navigate={navigate} />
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
        <ExportStudio key={`exp-tool-${route.toolId}`} toolId={route.toolId} navigate={navigate} />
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
