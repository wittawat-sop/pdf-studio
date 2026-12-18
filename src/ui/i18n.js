/**
 * PDF Studio i18n module — bilingual UI (TH/EN) with dark/light theme support.
 */

// Locale data
const locales = {
  th: {
    btn_merge: "เริ่มรวมไฟล์",
    btn_compress: "บีบอัด",
    btn_draw_signature: "วาดลายเซ็น",
    btn_sign_digitally: "เซ็นดิจิทัล",
    
    dropzone_drag_pdf: "ลากไฟล์ PDF มาวางที่นี่",
    dropzone_hint: "หรือคลิกเพื่อเปิดเครื่องมือรวมไฟล์",
    
    tool_title_compress: "บีบอัด",
    tool_desc_compress: "ลดขนาดไฟล์ PDF ให้เล็กลงในเบราว์เซอร์",
    tool_title_sign: "เซ็นดิจิทัล",
    tool_desc_sign: "เซ็นเอกสารด้วยลายเซ็นดิจิทัล PKCS#7 ในเบราว์เซอร์",
    tool_title_draw: "วาดลายเซ็น",
    tool_desc_draw: "วาดลายเซ็นบน canvas แล้ว embed ลง PDF ในเบราว์เซอร์",
    
    status_ready: "พร้อมใช้งาน",
    status_processing: "กำลังประมวลผล...",
    status_complete: "เสร็จสมบูรณ์!",
    
    error_no_file: "ไม่ได้ระบุไฟล์",
    error_page_range_invalid: 'รูปแบบไม่ถูกต้อง: "{p}" — ใช้ เช่น 1-3, 5, 7-9',
    error_out_of_pages: 'เกินจำนวนหน้า: "{p}" — ไฟล์มี {total} หน้า',
    
    label_new_page_for_signature: "เพิ่มหน้าใหม่สำหรับลายเซ็น",
    hint_unchecked_stamp_last_page: "ถ้าไม่ติ๊กช่องนี้ = ลายเซ็นจะถูกวางทับบนหน้าสุดท้าย",
    
    theme_dark: "☾ Dark",
    theme_light: "☀ Light",
  },
  
  en: {
    btn_merge: "Start Merging",
    btn_compress: "Compress",
    btn_draw_signature: "Draw Signature",
    btn_sign_digitally: "Sign Digitally",
    
    dropzone_drag_pdf: "Drag PDF files here",
    dropzone_hint: "or click to open merge tool",
    
    tool_title_compress: "Compress",
    tool_desc_compress: "Reduce PDF file size in browser",
    tool_title_sign: "Digital Sign",
    tool_desc_sign: "Sign documents with PKCS#7 digital signature",
    tool_title_draw: "Draw Signature",
    tool_desc_draw: "Draw on canvas and embed into PDF",
    
    status_ready: "Ready",
    status_processing: "Processing...",
    status_complete: "Done!",
    
    error_no_file: "No file selected",
    error_page_range_invalid: 'Invalid format: "{p}" — use like 1-3, 5, 7-9',
    error_out_of_pages: 'Exceeds page count: "{p}" — file has {total} pages',
    
    label_new_page_for_signature: "Add new page for signature",
    hint_unchecked_stamp_last_page: "If unchecked = signature stamps over last page",
    
    theme_dark: "☾ Dark",
    theme_light: "☀ Light",
  }
};

let currentLang = 'th';
let currentTheme = localStorage.getItem('theme') || 'light';

export function setLanguage(lang) {
  if (!locales[lang]) throw new Error(`Unsupported language: ${lang}`);
  currentLang = lang;
  updateAllUI();
}

export function getLanguage() {
  return currentLang;
}

export function t(key, params = {}) {
  const template = locales[currentLang][key] || key;
  let result = template;
  
  // Simple parameter interpolation: {{var}} or {var}
  for (const [k, v] of Object.entries(params)) {
    result = result.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
  }
  
  return result;
}

function updateAllUI() {
  // Update text elements marked with data-i18n attribute
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) {
      const translated = t(key);
      el.textContent = translated;
    }
  });
  
  // Update theme toggle labels
  document.querySelectorAll('.theme-toggle').forEach(btn => {
    btn.textContent = currentTheme === 'dark' 
      ? locales[currentLang].theme_light 
      : locales[currentLang].theme_dark;
  });
}

/** Initialize language and sync with localStorage */
export function initI18n() {
  const saved = localStorage.getItem('lang');
  if (saved && locales[saved]) {
    currentLang = saved;
  }
  
  document.documentElement.lang = currentLang === 'en' ? 'en' : 'th';
  
  // Set initial button label based on current language
  updateLanguageButton();
}

function updateLanguageButton() {
  const btn = document.querySelector('.lang-toggle');
  if (btn) {
    btn.textContent = currentLang === 'th' ? 'EN' : t('lang_th');
  }
}

export function toggleLanguage() {
  const newLang = currentLang === 'th' ? 'en' : 'th';
  setLanguage(newLang);
  localStorage.setItem('lang', newLang);
}

export { locales };