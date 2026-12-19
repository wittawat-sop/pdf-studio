/** Theme: light/dark toggle persisted in localStorage. */
import { t } from './i18n.js';

const KEY = 'theme';

function syncLabel(btn) {
  const dark = document.documentElement.dataset.theme === 'dark';
  btn.textContent = dark ? t('theme_light') : t('theme_dark');
}

export function toggleTheme() {
  const h = document.documentElement;
  h.dataset.theme = h.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(KEY, h.dataset.theme);
  document.querySelectorAll('.theme-toggle').forEach(syncLabel);
}

/** Wire every .theme-toggle button on the page. */
export function initTheme() {
  document.querySelectorAll('.theme-toggle').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
    syncLabel(btn);
  });
  document.addEventListener('langchange', () => {
    document.querySelectorAll('.theme-toggle').forEach(syncLabel);
  });
}