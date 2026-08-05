/**
 * data.js — 数据加载与进度管理
 *
 * 数据加载:
 *   - Tauri 模式: invoke('read_data_file', { filename })
 *   - 浏览器模式: fetch('../data/filename')
 *
 * 进度持久化:
 *   - Tauri 模式: invoke('save_progress', { data }) → 写入 app_data_dir
 *   - 浏览器模式: localStorage
 */

let _idiomData = null;
let _wordData = null;

export function isTauri() {
  return !!window.__TAURI__;
}

// ─── 数据加载 ──────────────────────────────────────────

export async function loadData() {
  if (_idiomData && _wordData) return { idiom: _idiomData, word: _wordData };

  const readJson = async (filename) => {
    if (isTauri()) {
      const text = await window.__TAURI__.core.invoke('read_data_file', { filename });
      return JSON.parse(text);
    }
    const resp = await fetch(`../data/${filename}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${filename}`);
    return resp.json();
  };

  _idiomData = await readJson('idioms.json');
  _wordData = await readJson('words.json');

  // 如果在 Tauri 模式, 从 Rust 加载进度
  if (isTauri()) {
    await loadProgressFromRust();
  }

  return { idiom: _idiomData, word: _wordData };
}

export function getData(type) {
  return type === 'word' ? _wordData : _idiomData;
}

export function getAllEntries(type) {
  const data = getData(type);
  if (!data) return [];
  return data.groups.flatMap(g => g.entries);
}

// ─── 进度管理 ──────────────────────────────────────────

const STORAGE_KEY = 'chengyu_progress';

/**
 * 进度结构:
 * {
 *   learned: { "cy_0001": true, ... },
 *   today: { date: "2026-08-04", count: 5, correct: 3, total: 4 },
 *   history: { "2026-08-04": { count: 5, correct: 3, total: 4 } }
 * }
 */

function defaultProgress() {
  return { learned: {}, today: null, history: {} };
}

function loadProgressLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return defaultProgress();
}

function saveProgressLocal(p) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

// ── Tauri 进度同步 ──

async function loadProgressFromRust() {
  try {
    const text = await window.__TAURI__.core.invoke('read_progress');
    const p = JSON.parse(text);
    if (p && typeof p === 'object' && p.learned) {
      // 用 Rust 端的进度覆盖 localStorage
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    }
  } catch (e) {
    console.warn('加载 Rust 进度失败, 使用 localStorage:', e);
  }
}

async function saveProgressToRust(p) {
  try {
    await window.__TAURI__.core.invoke('save_progress', { data: JSON.stringify(p) });
  } catch (e) {
    console.warn('保存进度到 Rust 失败:', e);
  }
}

// ── 进度操作 ──

function todayStr() {
  // 用本地时区，避免 UTC 导致凌晨 0-8 点仍算前一天
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ensureToday(p) {
  const today = todayStr();
  if (!p.today || p.today.date !== today) {
    if (p.today && p.today.date) {
      p.history[p.today.date] = {
        count: p.today.count,
        correct: p.today.correct,
        total: p.today.total,
      };
    }
    p.today = { date: today, count: 0, correct: 0, total: 0 };
  }
  return p;
}

function saveProgress(p) {
  saveProgressLocal(p);
  if (isTauri()) saveProgressToRust(p);
}

export function markLearned(id) {
  const p = loadProgressLocal();
  p.learned[id] = true;
  ensureToday(p);
  p.today.count++;
  saveProgress(p);
}

export function unmarkLearned(id) {
  const p = loadProgressLocal();
  if (p.learned[id]) {
    delete p.learned[id];
    // 若今日标记过，取消时减少今日已学数量
    const today = todayStr();
    if (p.today && p.today.date === today && p.today.count > 0) {
      p.today.count--;
    }
  }
  saveProgress(p);
}

export function isLearned(id) {
  return !!loadProgressLocal().learned[id];
}

export function recordQuiz(isCorrect) {
  const p = loadProgressLocal();
  ensureToday(p);
  p.today.total++;
  if (isCorrect) p.today.correct++;
  saveProgress(p);
}

export function getTodayStats() {
  const p = ensureToday(loadProgressLocal());
  saveProgressLocal(p);
  return { count: p.today.count, correct: p.today.correct, total: p.today.total };
}

export function getLearnedCount() {
  return Object.keys(loadProgressLocal().learned).length;
}
