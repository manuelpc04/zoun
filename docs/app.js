(() => {
  'use strict';

  const SLIDE_COUNT = 4;

  const I18N = {
    es: {
      pageTitle: 'Zoun — Menú rápido superpuesto para Windows',
      'hero.title': 'Controla música, audio y Discord sin hacer Alt+Tab.',
      'hero.lead':
        'Un menú lateral superpuesto para Windows inspirado en el menú rápido de PS4. Ábrelo desde tu mando o teclado sobre juegos en ventana sin bordes.',
      'hero.download': 'Descargar para Windows',
      'hero.source': 'Ver código fuente',
      'hero.meta': 'Windows 10/11 x64 · Tauri 2 + Rust · Sin inyección ni hooks · MIT',
      'theme.0': 'Oscuro dinámico 1',
      'theme.1': 'Oscuro dinámico 2',
      'theme.2': 'Claro dinámico 1',
      'theme.3': 'Claro dinámico 2',
      'f1.title': 'Música y carátula en vivo',
      'f1.desc':
        'Controla Spotify, el navegador o cualquier reproductor compatible con SMTC de Windows. El panel adapta su acento a la carátula que suena.',
      'f2.title': 'Mezclador por aplicación',
      'f2.desc':
        'Sube o baja el volumen maestro y el de cada aplicación por separado mediante WASAPI, con mute rápido por proceso y sin abrir el mezclador del sistema.',
      'f3.title': 'Discord local y cualquier mando',
      'f3.desc':
        'Canales rápidos, ping, mute/deafen y volumen de 0 a 200% por persona usando RPC local. Navegable con DualSense, DualShock 4, Xbox, Switch Pro o HID.',
      'controls.title': 'Controles',
      'controls.kbdTab': 'Teclado',
      'controls.note':
        'Todos los combos, la duración de pulsación y los atajos rápidos se pueden reasignar desde Ajustes.',
      'install.title': 'Instalación',
      'install.s1Title': 'Descarga la última release',
      'install.s1Desc':
        'Disponible como instalador (.exe / .msi) o ejecutable portable. Arranca en la bandeja del sistema sin ventana abierta.',
      'install.s2Title': 'Ábrelo sobre juegos en ventana sin bordes',
      'install.s2Desc':
        'Pulsa Ctrl+Shift+Space, F8 o mantén el botón PS / Xbox / Home. Al no inyectar código en el juego, requiere modo Borderless Windowed.',
      'install.s3Title': 'Conecta Discord en local (opcional)',
      'install.s3Desc':
        'Usa el IPC local de Discord sin bots ni servidores externos; las credenciales se cifran con Windows DPAPI.',
      'install.s3Link': 'Guía de configuración →',
      'install.smartscreen':
        '<strong>Nota sobre SmartScreen:</strong> al distribuirse sin certificado comercial de pago, Windows puede avisar de «Editor desconocido» la primera vez (<em>Más información → Ejecutar de todas formas</em>). También puedes compilarlo desde el repositorio.',
      'footer.copy': 'Zoun · Licencia MIT © 2026 Manuel Pérez',
      'footer.discord': 'Guía Discord',
      'footer.contributing': 'Contribuir',
      'footer.security': 'Seguridad',
      themeToLight: 'Cambiar a tema claro',
      themeToDark: 'Cambiar a tema oscuro',
      discordGuideUrl: 'https://github.com/manuelpc04/zoun/blob/main/docs/DISCORD_SETUP.es.md',
    },
    en: {
      pageTitle: 'Zoun — Console-inspired quick overlay menu for Windows',
      'hero.title': 'Control music, audio, and Discord without Alt-Tabbing.',
      'hero.lead':
        'A side overlay menu for Windows inspired by the PS4 quick menu. Pull it up from your controller or keyboard over borderless windowed games.',
      'hero.download': 'Download for Windows',
      'hero.source': 'View source code',
      'hero.meta': 'Windows 10/11 x64 · Tauri 2 + Rust · No injection or hooks · MIT',
      'theme.0': 'Dark dynamic 1',
      'theme.1': 'Dark dynamic 2',
      'theme.2': 'Light dynamic 1',
      'theme.3': 'Light dynamic 2',
      'f1.title': 'Live music & cover art',
      'f1.desc':
        'Control Spotify, your browser, or any player integrated with Windows SMTC. The panel adapts its accent palette to the current album art.',
      'f2.title': 'Per-app volume mixer',
      'f2.desc':
        'Adjust master volume and individual running apps via WASAPI, with quick per-process mute and no need to open the system mixer.',
      'f3.title': 'Local Discord & any controller',
      'f3.desc':
        'Quick voice channels, ping, mute/deafen, and 0–200% per-user volume over local RPC. Works with DualSense, DualShock 4, Xbox, Switch Pro, and generic HID.',
      'controls.title': 'Controls',
      'controls.kbdTab': 'Keyboard',
      'controls.note':
        'All button combos, hold duration, and quick actions can be rebound in Settings.',
      'install.title': 'Installation',
      'install.s1Title': 'Download the latest release',
      'install.s1Desc':
        'Available as an installer (.exe / .msi) or a portable binary. Starts quietly in the system tray with no open window.',
      'install.s2Title': 'Open over borderless windowed games',
      'install.s2Desc':
        'Press Ctrl+Shift+Space, F8, or hold the PS / Xbox / Home button. Because it uses no game injection or hooks, Borderless Windowed mode is required.',
      'install.s3Title': 'Connect local Discord (optional)',
      'install.s3Desc':
        'Talks to Discord over local IPC with no bots or external servers; credentials are encrypted using Windows DPAPI.',
      'install.s3Link': 'Setup guide →',
      'install.smartscreen':
        '<strong>SmartScreen note:</strong> because this is an independent open-source build without a paid signing certificate, Windows may show "Unknown publisher" on first launch (<em>More info → Run anyway</em>). You can also build it from source.',
      'footer.copy': 'Zoun · MIT License © 2026 Manuel Pérez',
      'footer.discord': 'Discord Guide',
      'footer.contributing': 'Contributing',
      'footer.security': 'Security',
      themeToLight: 'Switch to light theme',
      themeToDark: 'Switch to dark theme',
      discordGuideUrl: 'https://github.com/manuelpc04/zoun/blob/main/docs/DISCORD_SETUP.md',
    },
  };

  const SHORTCUTS = {
    ps: [
      { key: 'PS (1 s)', es: 'Abrir / cerrar Zoun', en: 'Open / close Zoun' },
      { key: '△', es: 'Play / Pausa', en: 'Play / Pause' },
      { key: 'L1 / R1', es: 'Canción anterior / siguiente', en: 'Previous / Next track' },
      { key: '□ · L2', es: 'Mutear / Ensordecer Discord', en: 'Discord Mute / Deafen' },
      { key: 'R2', es: 'Silenciar volumen maestro', en: 'Master volume mute' },
    ],
    xbox: [
      { key: 'Xbox (1 s)', es: 'Abrir / cerrar Zoun', en: 'Open / close Zoun' },
      { key: 'Y', es: 'Play / Pausa', en: 'Play / Pause' },
      { key: 'LB / RB', es: 'Canción anterior / siguiente', en: 'Previous / Next track' },
      { key: 'X · LT', es: 'Mutear / Ensordecer Discord', en: 'Discord Mute / Deafen' },
      { key: 'RT', es: 'Silenciar volumen maestro', en: 'Master volume mute' },
    ],
    kbd: [
      { key: 'Ctrl+Shift+Space', es: 'Abrir / cerrar Zoun', en: 'Open / close Zoun' },
      { key: 'F8', es: 'Atajo global alternativo', en: 'Alternate global toggle' },
      { key: '↑ ↓ ← →', es: 'Navegar tarjetas y sliders', en: 'Navigate cards & sliders' },
      { key: 'Enter / Space', es: 'Activar control enfocado', en: 'Activate focused control' },
      { key: 'Esc', es: 'Volver o cerrar menú', en: 'Back or close menu' },
    ],
  };

  const state = {
    lang: 'es',
    slide: 0,
    pad: 'ps',
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const systemLight = window.matchMedia('(prefers-color-scheme: light)');

  function getEffectiveTheme() {
    const explicit = document.documentElement.dataset.theme;
    if (explicit === 'light' || explicit === 'dark') return explicit;
    return systemLight.matches ? 'light' : 'dark';
  }

  function updateThemeButton() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const dict = I18N[state.lang];
    const isLight = getEffectiveTheme() === 'light';
    const label = isLight ? dict.themeToDark : dict.themeToLight;
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  function toggleTheme() {
    const next = getEffectiveTheme() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('zoun-theme', next);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    updateThemeButton();

    if (next === 'light' && state.slide < 2) {
      applySlide(2);
    } else if (next === 'dark' && state.slide >= 2) {
      applySlide(0);
    }
  }

  function applySlide(index) {
    state.slide = ((index % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;

    document.querySelectorAll('.shot-img').forEach((img, i) => {
      img.classList.toggle('is-active', i === state.slide);
    });

    document.querySelectorAll('.theme-chip').forEach((chip, i) => {
      const active = i === state.slide;
      chip.classList.remove('is-active');
      chip.setAttribute('aria-selected', String(active));
      if (active) {
        void chip.offsetWidth;
        chip.classList.add('is-active');
      }
    });
  }

  function renderShortcuts(pad) {
    state.pad = pad;
    const list = document.getElementById('shortcut-list');
    if (!list) return;

    const rows = SHORTCUTS[pad] || SHORTCUTS.ps;
    list.innerHTML = rows
      .map(
        (r) => `
        <div class="shortcut-row">
          <dt>${state.lang === 'es' ? r.es : r.en}</dt>
          <dd><kbd class="kbd">${r.key}</kbd></dd>
        </div>
      `,
      )
      .join('');

    document.querySelectorAll('.pad-tab').forEach((btn) => {
      const active = btn.dataset.pad === pad;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function applyLanguage(lang) {
    state.lang = lang;
    const dict = I18N[lang];
    document.documentElement.lang = lang;
    document.title = dict.pageTitle;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.dataset.i18nHtml;
      if (dict[key]) el.innerHTML = dict[key];
    });

    document.querySelectorAll('[data-lang]').forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const guide = document.getElementById('discord-guide-link');
    const footerGuide = document.getElementById('footer-discord-link');
    if (guide) guide.href = dict.discordGuideUrl;
    if (footerGuide) footerGuide.href = dict.discordGuideUrl;

    renderShortcuts(state.pad);
    updateThemeButton();
  }

  function init() {
    document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);

    systemLight.addEventListener?.('change', () => {
      if (!document.documentElement.dataset.theme) {
        updateThemeButton();
      }
    });

    document.getElementById('shot-trigger')?.addEventListener('click', () => {
      applySlide(state.slide + 1);
    });

    document.querySelectorAll('.theme-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        applySlide(Number(chip.dataset.slide));
      });

      chip.querySelector('.theme-chip-fill')?.addEventListener('animationend', (event) => {
        if (event.animationName !== 'chipFill' || reducedMotion.matches) return;
        if (chip.classList.contains('is-active')) {
          applySlide(state.slide + 1);
        }
      });
    });

    document.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyLanguage(btn.dataset.lang);
      });
    });

    document.querySelectorAll('.pad-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderShortcuts(btn.dataset.pad);
      });
    });

    applyLanguage('es');
    applySlide(getEffectiveTheme() === 'light' ? 2 : 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
