/** Theme: light/dark toggle persisted in localStorage. */
import { t, getLanguage } from './i18n.js';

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
  // Also wire language toggle if present
  const langBtn = document.querySelector('.lang-toggle');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      const newLang = getLanguage() === 'th' ? 'en' : 'th';
      setLanguage(newLang);
      localStorage.setItem('lang', newLang);
      
      // Update button label based on current language after switch
      updateLanguageButton();
    });
  }
  
  document.querySelectorAll('.theme-toggle').forEach((btn) => {
    btn.addEventListener('click', toggleTheme);
    syncLabel(btn);
  });
}

function updateLanguageButton() {
  const btn = document.querySelector('.lang-toggle');
  if (btn) {
    const lang = getLanguage();
    btn.textContent = lang === 'th' ? 'EN' : t('lang_th');
  }
}