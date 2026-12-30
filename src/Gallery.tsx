import { useEffect, useMemo, useRef, useState } from 'react';
import { KairoMark } from './KairoMark';
import { categories, projectRoute, routeFor, tools, type ToolId } from './registry';
import { ThemeControl } from './ThemeControl';
import { defaults, presets } from './model';
import { artwork } from './art';
import {
  createProject,
  makeId,
  parseImportedProject,
  PROJECT_TEMPLATES,
  serializeProjectV3,
  type Project,
  type SceneDimensions,
} from './projectModel';
import {
  deleteProjectById,
  migrateLegacyProjectsOnce,
  persistProject,
} from './projectStore';
import { importProjectBundle } from './assets/projectBundle';
import { EFFECT_FAMILIES } from './effects/registry';
import { instantiatePresetScene, KAIRO_PRESETS } from './presets/kairoPresets';
import { CommandSearch, FOCUSED_TOOLS } from './components/CommandSearch';
import { PresetThumb } from './components/PresetThumb';
import { SceneDialog } from './components/SceneDialog';
import { usePrivacy } from './privacy/PrivacyProvider';
import {
  IconCopy,
  IconEdit,
  IconExport,
  IconHeart,
  IconImport,
  IconPlus,
  IconSearch,
  IconTrash,
} from './components/Icons';
import './gallery.css';

type HomeView = 'discover' | 'presets' | 'projects' | 'favorites';

const readFavs = (): ToolId[] => {
  try {
    const v = JSON.parse(localStorage.getItem('kairo:favorites') || '[]');
    return Array.isArray(v) ? v.filter((x) => tools.some((t) => t.id === x)) : [];
  } catch {
    return [];
  }
};

const writeFavs = (value: ToolId[]) => {
  try {
    localStorage.setItem('kairo:favorites', JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
};

export function recordRecent(id: ToolId) {
  try {
    const prev = JSON.parse(localStorage.getItem('kairo:recent') || '[]');
    const clean = Array.isArray(prev) ? prev.filter((x) => x !== id && tools.some((t) => t.id === x)) : [];
    localStorage.setItem('kairo:recent', JSON.stringify([id, ...clean].slice(0, 6)));
  } catch {
    // ignore
  }
}

const PREVIEW_PNG_TOOLS = new Set<ToolId>([
  'LIQUID',
  'VORONOI',
  'REACTION',
  'FRACTAL',
  'CHROMA',
  'OPTICS',
  'CAUSTICS',
  'KALEIDO',
  'MORPH',
  'SWARM',
  'SAND',
]);

function EnginePreview({ id }: { id: ToolId }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = PREVIEW_PNG_TOOLS.has(id)
    ? `${import.meta.env.BASE_URL}previews/${id.toLowerCase()}.png`
    : `${import.meta.env.BASE_URL}previews/${id.toLowerCase()}.svg`;

  const fallbackSvg = useMemo(() => {
    if (!imgFailed) return '';
    const preset = presets.find((x) => x.tool === id);
    return artwork({ ...defaults, ...preset?.patch, tool: id }, 1.2);
  }, [imgFailed, id]);

  if (imgFailed && fallbackSvg) {
    return <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: fallbackSvg }} />;
  }

  return (
    <img
      src={src}
      alt={`${tools.find((t) => t.id === id)?.name ?? id} preview`}
      loading="lazy"
      onError={() => setImgFailed(true)}
    />
  );
}

function downloadJson(text: string, filename: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Gallery({
  navigate,
  initialView = 'discover',
}: {
  navigate: (path: string) => void;
  initialView?: HomeView;
}) {
  const { openSettings } = usePrivacy();
  const [view, setView] = useState<HomeView>(initialView);
  const [category, setCategory] = useState<string>('All');
  const [presetFamily, setPresetFamily] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState<ToolId[]>(() => readFavs());
  const [projects, setProjects] = useState<Project[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    migrateLegacyProjectsOnce()
      .then(setProjects)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  const toggleFav = (id: ToolId) => {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    writeFavs(next);
  };

  const filteredTools = useMemo(() => {
    const q = query.toLowerCase().trim();
    return tools.filter((t) => {
      if (view === 'favorites' && !favorites.includes(t.id)) return false;
      if (view === 'discover' && category !== 'All' && t.category !== category) return false;
      if (q && !`${t.name} ${t.description} ${t.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [view, category, query, favorites]);

  const filteredPresets = useMemo(() => {
    const q = query.toLowerCase().trim();
    return KAIRO_PRESETS.filter((p) => {
      if (presetFamily !== 'all' && p.family !== presetFamily) return false;
      if (q && !`${p.name} ${p.description} ${p.family} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [presetFamily, query]);

  const handleOpenPreset = async (presetId: string) => {
    const preset = KAIRO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const proj = createProject('TYPE', { name: preset.name, width: preset.width, height: preset.height });
    const scene = instantiatePresetScene(preset);
    proj.scenes = [scene];
    proj.activeSceneId = scene.id;
    await persistProject(proj);
    setProjects((prev) => [proj, ...prev]);
    navigate(projectRoute(proj.id, scene.id));
  };

  const handleCreateProject = async (data: { name: string; engineId: ToolId; dimensions: SceneDimensions }) => {
    const proj = createProject(data.engineId, {
      name: data.name,
      width: data.dimensions.width,
      height: data.dimensions.height,
    });
    await persistProject(proj);
    setProjects((prev) => [proj, ...prev]);
    setDialogOpen(false);
    navigate(projectRoute(proj.id, proj.activeSceneId));
  };

  const handleTemplate = async (tplId: string) => {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const proj = createProject(tpl.engineId, {
      name: tpl.name,
      width: tpl.width,
      height: tpl.height,
      patch: tpl.patch,
    });
    await persistProject(proj);
    setProjects((prev) => [proj, ...prev]);
    navigate(projectRoute(proj.id, proj.activeSceneId));
  };

  const handleOpenTool = async (id: ToolId) => {
    recordRecent(id);
    navigate(routeFor(id));
  };

  const handleRenameProject = async (proj: Project) => {
    const name = window.prompt('Rename project', proj.name);
    if (!name || !name.trim()) return;
    const updated = { ...proj, name: name.trim().slice(0, 80), updatedAt: Date.now() };
    await persistProject(updated);
    setProjects((prev) => prev.map((x) => (x.id === proj.id ? updated : x)));
  };

  const handleDuplicateProject = async (proj: Project) => {
    const copy: Project = {
      ...structuredClone(proj),
      id: makeId('prj'),
      name: `${proj.name} copy`.slice(0, 80),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await persistProject(copy);
    setProjects((prev) => [copy, ...prev]);
    setNotice(`Duplicated “${proj.name}”`);
  };

  const handleDeleteProject = async (proj: Project) => {
    if (!window.confirm(`Delete project “${proj.name}”? This removes it from local browser storage.`)) return;
    await deleteProjectById(proj.id);
    setProjects((prev) => prev.filter((x) => x.id !== proj.id));
    setNotice(`Deleted “${proj.name}”`);
  };

  return (
    <div className="home">
      <header className="home-header">
        <a
          className="home-brand"
          href={import.meta.env.BASE_URL}
          onClick={(e) => {
            e.preventDefault();
            navigate(import.meta.env.BASE_URL);
          }}
        >
          <KairoMark />
          <span>Kairo Studio</span>
        </a>

        <nav className="home-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`home-nav-btn${view === 'discover' ? ' active' : ''}`}
            onClick={() => setView('discover')}
          >
            Discover
          </button>
          <button
            type="button"
            className={`home-nav-btn${view === 'presets' ? ' active' : ''}`}
            onClick={() => setView('presets')}
          >
            Presets
          </button>
          <button
            type="button"
            className={`home-nav-btn${view === 'projects' ? ' active' : ''}`}
            onClick={() => setView('projects')}
          >
            Projects
          </button>
          <button
            type="button"
            className={`home-nav-btn${view === 'favorites' ? ' active' : ''}`}
            onClick={() => setView('favorites')}
          >
            Favorites
          </button>
        </nav>

        <div className="home-header-actions">
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Command search"
            title="Command search (Ctrl+K)"
            onClick={() => setSearchOpen(true)}
          >
            <IconSearch />
          </button>
          <ThemeControl />
          <button
            type="button"
            className="ui-btn ui-btn-primary"
            onClick={() => setDialogOpen(true)}
          >
            <IconPlus />
            New Project
          </button>
        </div>
      </header>

      <main className="home-main">
        {view === 'presets' ? (
          <>
            <div className="home-toolbar">
              <div className="home-categories" role="group" aria-label="Filter presets by family">
                <button
                  type="button"
                  className={`cat-btn${presetFamily === 'all' ? ' active' : ''}`}
                  onClick={() => setPresetFamily('all')}
                >
                  All
                </button>
                {EFFECT_FAMILIES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`cat-btn${presetFamily === f.id ? ' active' : ''}`}
                    onClick={() => setPresetFamily(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <label className="home-search">
                <IconSearch />
                <input
                  aria-label="Search presets"
                  type="search"
                  placeholder="Search presets…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            <div className="engine-grid">
              {filteredPresets.map((pr) => (
                <article className="engine-card" key={pr.id}>
                  <a
                    className="engine-thumb"
                    href={`${import.meta.env.BASE_URL}#/presets/${pr.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      void handleOpenPreset(pr.id);
                    }}
                  >
                    <PresetThumb preset={pr} />
                  </a>
                  <div className="engine-meta">
                    <div className="engine-meta-text">
                      <h3>{pr.name}</h3>
                      <p>{pr.description}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : view !== 'projects' ? (
          <>
            {view === 'discover' && (
              <>
                <section className="kairo-hero" aria-label="Featured studio overview">
                  <div className="kairo-hero-copy">
                    <h1>Motion typography &amp; procedural graphics.</h1>
                    <p>Local-first multi-layer studio for kinetic type, GPU simulations, optical materials, and frame-accurate exports.</p>
                    <div className="kairo-hero-actions">
                      <button
                        type="button"
                        className="ui-btn ui-btn-primary"
                        onClick={() => void handleOpenPreset('kp-latitude-globe')}
                      >
                        Open Studio
                      </button>
                      <button
                        type="button"
                        className="ui-btn"
                        onClick={() => setView('presets')}
                      >
                        Browse Presets
                      </button>
                    </div>
                  </div>
                  <div className="kairo-hero-art">
                    <PresetThumb preset={KAIRO_PRESETS.find((x) => x.id === 'kp-mobius-band') ?? KAIRO_PRESETS[0]} />
                  </div>
                </section>
                <div className="focused-strip" aria-label="Focused tools">
                  {FOCUSED_TOOLS.map((ft) => (
                    <button
                      key={ft.id}
                      type="button"
                      className="focused-card"
                      onClick={() => navigate(`${import.meta.env.BASE_URL}#/tools/${ft.id}`)}
                    >
                      <strong>{ft.name}</strong>
                      <span>{ft.sub}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="home-toolbar">
              <div className="home-categories" role="group" aria-label="Filter by category">
                {view === 'discover' &&
                  categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`cat-btn${category === cat ? ' active' : ''}`}
                      aria-pressed={category === cat}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
              </div>

              <label className="home-search">
                <IconSearch />
                <input
                  aria-label="Search engines"
                  type="search"
                  placeholder="Search…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>

            {filteredTools.length === 0 ? (
              <div className="empty-state">
                <h3>{view === 'favorites' ? 'No favorites yet' : 'No matching engines'}</h3>
                <p>
                  {view === 'favorites'
                    ? 'Star any engine in Discover to pin it here.'
                    : 'Try another search term or category.'}
                </p>
                <button
                  type="button"
                  className="ui-btn"
                  onClick={() => {
                    setCategory('All');
                    setQuery('');
                    setView('discover');
                  }}
                >
                  Browse engines
                </button>
              </div>
            ) : (
              <div className="engine-grid">
                {filteredTools.map((tool) => {
                  const isFav = favorites.includes(tool.id);
                  return (
                    <article className="engine-card" key={tool.id}>
                      <a
                        className="engine-thumb"
                        href={routeFor(tool.id)}
                        aria-label={`Open ${tool.name}`}
                        onClick={(e) => {
                          e.preventDefault();
                          void handleOpenTool(tool.id);
                        }}
                      >
                        <EnginePreview id={tool.id} />
                      </a>
                      <div className="engine-meta">
                        <div className="engine-meta-text">
                          <h3>
                            <a
                              href={routeFor(tool.id)}
                              onClick={(e) => {
                                e.preventDefault();
                                void handleOpenTool(tool.id);
                              }}
                            >
                              {tool.name}
                            </a>
                          </h3>
                          <p>{tool.description}</p>
                        </div>
                        <button
                          type="button"
                          className={`engine-fav-btn${isFav ? ' active' : ''}`}
                          aria-label={`${isFav ? 'Remove' : 'Add'} ${tool.name} favorite`}
                          aria-pressed={isFav}
                          onClick={() => toggleFav(tool.id)}
                        >
                          <IconHeart filled={isFav} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="projects-section">
            <section>
              <div className="projects-block-head">
                <h2>Saved projects</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="ui-btn" onClick={() => importRef.current?.click()}>
                    <IconImport />
                    Import JSON
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const imported = parseImportedProject(await f.text());
                        imported.id = makeId('prj');
                        imported.updatedAt = Date.now();
                        await persistProject(imported);
                        setProjects((prev) => [imported, ...prev]);
                        setNotice(`Imported “${imported.name}”`);
                      } catch {
                        setNotice('Invalid project JSON file.');
                      }
                    }}
                  />
                </div>
              </div>

              {projects.length === 0 ? (
                <div className="empty-state">
                  <h3>No saved projects</h3>
                  <p>Create a project or start from a template below.</p>
                  <button type="button" className="ui-btn ui-btn-primary" onClick={() => setDialogOpen(true)}>
                    New Project
                  </button>
                </div>
              ) : (
                <div className="project-grid">
                  {projects.map((proj) => {
                    const activeScene = proj.scenes.find((s) => s.id === proj.activeSceneId) ?? proj.scenes[0];
                    return (
                      <article className="project-card" key={proj.id}>
                        <div className="project-card-top">
                          <div>
                            <h3>{proj.name}</h3>
                            <p className="project-card-sub">
                              {proj.scenes.length} {proj.scenes.length === 1 ? 'scene' : 'scenes'} · {activeScene.dimensions.width}×{activeScene.dimensions.height}
                            </p>
                          </div>
                        </div>
                        <div className="project-card-actions">
                          <button
                            type="button"
                            className="ui-btn ui-btn-primary ui-btn-sm"
                            onClick={() => navigate(projectRoute(proj.id, activeScene.id))}
                          >
                            Open
                          </button>
                          <button type="button" className="ui-icon-btn" aria-label="Rename project" onClick={() => void handleRenameProject(proj)}>
                            <IconEdit />
                          </button>
                          <button type="button" className="ui-icon-btn" aria-label="Duplicate project" onClick={() => void handleDuplicateProject(proj)}>
                            <IconCopy />
                          </button>
                          <button
                            type="button"
                            className="ui-icon-btn"
                            aria-label="Export project JSON"
                            onClick={() => downloadJson(serializeProjectV3(proj), `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`)}
                          >
                            <IconExport />
                          </button>
                          <button type="button" className="ui-icon-btn" aria-label="Delete project" onClick={() => void handleDeleteProject(proj)}>
                            <IconTrash />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <div className="projects-block-head">
                <h2>Templates</h2>
              </div>
              <div className="template-grid">
                {PROJECT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="template-card"
                    onClick={() => void handleTemplate(tpl.id)}
                  >
                    <strong>{tpl.name}</strong>
                    <span>{tpl.description}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="home-footer">
        <span>Kairo Studio</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          <button
            type="button"
            className="pr-btn-link"
            style={{ fontSize: 'inherit', padding: 0, textDecoration: 'none' }}
            onClick={openSettings}
          >
            Privacy &amp; cookie settings
          </button>
          <a
            href="#/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate(`${import.meta.env.BASE_URL}#/privacy`);
            }}
          >
            Privacy
          </a>
          <a
            href="#/credits"
            onClick={(e) => {
              e.preventDefault();
              navigate(`${import.meta.env.BASE_URL}#/credits`);
            }}
          >
            Credits
          </a>
          <a
            href="#/design-system"
            onClick={(e) => {
              e.preventDefault();
              navigate(`${import.meta.env.BASE_URL}#/design-system`);
            }}
          >
            Design system
          </a>
          <a href="https://github.com/Harsha754-ml/kairo-studio" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </footer>

      {dialogOpen && (
        <SceneDialog
          mode="new-project"
          initialName="Untitled project"
          onCancel={() => setDialogOpen(false)}
          onConfirm={(d) => void handleCreateProject(d)}
        />
      )}

      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        navigate={navigate}
        onApplyPreset={(pr) => void handleOpenPreset(pr.id)}
      />

      {notice && <div className="ui-toast" role="status">{notice}</div>}
    </div>
  );
}
