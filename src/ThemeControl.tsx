import { useEffect, useState } from 'react';
import { IconMoon, IconSun } from './components/Icons';

type Theme = 'light' | 'dark' | 'system';

const read = (): Theme => {
  try {
    const x = localStorage.getItem('kairo:theme');
    return x === 'light' || x === 'system' ? x : 'dark';
  } catch {
    return 'dark';
  }
};

export function ThemeControl() {
  const [theme, setTheme] = useState<Theme>(read);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  return (
    <label className="theme-control" title="Color theme">
      {theme === 'light' ? <IconSun /> : <IconMoon />}
      <select
        aria-label="Color theme"
        value={theme}
        onChange={(e) => {
          const next = e.target.value as Theme;
          setTheme(next);
          try {
            localStorage.setItem('kairo:theme', next);
          } catch {
            // theme still applies in memory
          }
        }}
      >
        <option value="dark">Dark</option>
        <option value="light">Light</option>
        <option value="system">Auto</option>
      </select>
    </label>
  );
}
