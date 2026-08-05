/**
 * settings.js — 设置面板（主题色、字体大小、置顶）
 */

const SETTINGS_KEY = 'chengyu_settings';

const defaults = {
  theme: 'red',
  mode: 'light',
  fontsize: 'medium',
  alwaysOnTop: false,
  closeAction: 'ask',  // ask | minimize | quit
};

function load() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {}
  return { ...defaults };
}

function save(s) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

function apply(s) {
  document.body.dataset.theme = s.theme;
  document.body.dataset.mode = s.mode;
  document.body.dataset.fs = s.fontsize;

  // 置顶通过 Tauri 命令控制
  if (window.__TAURI__) {
    window.__TAURI__.core.invoke('set_always_on_top', { value: s.alwaysOnTop });
  }

  // 更新 UI 状态
  updateThemeUI(s.theme);
  updateModeUI(s.mode);
  updateFsUI(s.fontsize);
  updateCloseUI(s.closeAction);
  const toggle = document.getElementById('alwaysOnTop');
  if (toggle) toggle.checked = s.alwaysOnTop;
}

function updateThemeUI(active) {
  document.querySelectorAll('.theme-dot').forEach(d => {
    d.classList.toggle('active', d.dataset.theme === active);
  });
}

function updateFsUI(active) {
  document.querySelectorAll('#fontsizePicker .fs-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.fs === active);
  });
}

function updateModeUI(active) {
  document.querySelectorAll('#modePicker .fs-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === active);
  });
}

function updateCloseUI(active) {
  document.querySelectorAll('#closePicker .fs-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.action === active);
  });
}

/** 获取当前设置（供其他模块读取） */
export function getSettings() {
  return load();
}

/** 设置关闭行为（供 app.js 记住选择） */
export function setCloseAction(action) {
  const s = load();
  s.closeAction = action;
  save(s);
  apply(s);
}

export function init() {
  const settings = load();
  apply(settings);

  // ── 主题色 ──
  document.querySelectorAll('.theme-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      const s = load();
      s.theme = dot.dataset.theme;
      save(s);
      apply(s);
    });
  });

  // ── 字体大小 ──
  document.querySelectorAll('.fontsize-picker#fontsizePicker .fs-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = load();
      s.fontsize = btn.dataset.fs;
      save(s);
      apply(s);
    });
  });

  // ── 日间/夜间 ──
  document.querySelectorAll('#modePicker .fs-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = load();
      s.mode = btn.dataset.mode;
      save(s);
      apply(s);
    });
  });

  // ── 置顶 ──
  const $alwaysOnTop = document.getElementById('alwaysOnTop');
  $alwaysOnTop.addEventListener('change', () => {
    const s = load();
    s.alwaysOnTop = $alwaysOnTop.checked;
    save(s);
    apply(s);
  });

  // ── 关闭行为 ──
  document.querySelectorAll('#closePicker .fs-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = load();
      s.closeAction = btn.dataset.action;
      save(s);
      apply(s);
    });
  });
}
