/**
 * app.js — 主控制器
 */
import { loadData, getTodayStats, getLearnedCount, isTauri } from './data.js';
import * as browse from './browse.js';
import * as card from './card.js';
import * as quiz from './quiz.js';
import * as settings from './settings.js';

const $tabs = document.querySelectorAll('.tab');
const $views = document.querySelectorAll('.view');
const $todayCount = document.getElementById('todayCount');
const $totalCount = document.getElementById('totalCount');

// ─── 视图切换 ──────────────────────────────────────────

function switchView(mode) {
  $tabs.forEach(t => t.classList.toggle('active', t.dataset.mode === mode));
  $views.forEach(v => v.classList.remove('active'));
  document.getElementById(`view${mode.charAt(0).toUpperCase() + mode.slice(1)}`).classList.add('active');

  // 切换到卡片模式时刷新组选择器
  if (mode === 'card') card.rebuildGroupSelect();
}

$tabs.forEach(tab => {
  tab.addEventListener('click', () => switchView(tab.dataset.mode));
});

// ─── 统计更新 ──────────────────────────────────────────

function updateStats() {
  const today = getTodayStats();
  const total = getLearnedCount();
  $todayCount.textContent = today.count;
  $totalCount.textContent = total;
}

// 暴露给其他模块调用，标记掌握后立即刷新
window.__refreshStats = updateStats;

// 监听统计变化事件
window.addEventListener('stats-changed', updateStats);

// 兜底：每 5 秒刷新统计
setInterval(updateStats, 5000);

// ─── 关闭确认弹窗 ────────────────────────────────────────

const $closeModal = document.getElementById('closeModal');
const $closeMinimize = document.getElementById('closeMinimize');
const $closeQuit = document.getElementById('closeQuit');
const $closeBackdrop = document.getElementById('closeModalBackdrop');

$closeMinimize.addEventListener('click', () => {
  $closeModal.classList.remove('open');
  settings.setCloseAction('minimize');  // 记住选择
  if (isTauri()) window.__TAURI__.core.invoke('hide_window');
});

$closeQuit.addEventListener('click', () => {
  $closeModal.classList.remove('open');
  settings.setCloseAction('quit');  // 记住选择
  if (isTauri()) window.__TAURI__.core.invoke('force_quit');
});

$closeBackdrop.addEventListener('click', () => {
  $closeModal.classList.remove('open');
});

// 暴露全局函数供 Rust eval 调用
// 根据设置决定：每次询问 / 直接最小化 / 直接退出
window.__showCloseDialog = () => {
  const action = settings.getSettings().closeAction;
  if (action === 'minimize') {
    if (isTauri()) window.__TAURI__.core.invoke('hide_window');
    return;
  }
  if (action === 'quit') {
    if (isTauri()) window.__TAURI__.core.invoke('force_quit');
    return;
  }
  $closeModal.classList.add('open');
};

// ─── 初始化 ────────────────────────────────────────────

async function init() {
  console.log('🀄 成语卡片启动中...');

  try {
    await loadData();
    console.log('✅ 数据加载完成');
  } catch (err) {
    console.error('❌ 数据加载失败:', err);
    document.body.innerHTML = `<div style="padding:40px;text-align:center;color:#b5302a">
      <h2>数据加载失败</h2>
      <p>${err.message}</p>
      <p style="margin-top:10px;font-size:13px;color:#999">请确认 data/idioms.json 和 data/words.json 存在</p>
    </div>`;
    return;
  }

  browse.init();
  card.init();
  quiz.init();
  settings.init();
  updateStats();

  console.log('✅ 初始化完成');
}

init();
