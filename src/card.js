/**
 * card.js — 卡片翻转模式
 */
import { getData, markLearned, unmarkLearned, isLearned } from './data.js';
import { createOption } from './ui.js';

const $scene = document.getElementById('cardScene');
const $card = document.getElementById('card');
const $word = document.getElementById('cardWord');
const $def = document.getElementById('cardDefinition');
const $ex = document.getElementById('cardExample');
const $sen = document.getElementById('cardSentiment');
const $counter = document.getElementById('cardCounter');
const $groupSelect = document.getElementById('cardGroupSelect');
const $prev = document.getElementById('cardPrev');
const $next = document.getElementById('cardNext');
const $mark = document.getElementById('cardMark');

let currentType = 'idiom';
let currentEntries = [];
let currentIdx = 0;
let isFlipped = false;

export function init() {
  // 翻转
  $card.addEventListener('click', flip);

  // 导航
  $prev.addEventListener('click', () => go(-1));
  $next.addEventListener('click', () => go(1));

  // 标记
  $mark.addEventListener('click', toggleMastered);

  // 组选择
  $groupSelect.addEventListener('change', () => {
    const val = $groupSelect.value;
    if (val === 'all') {
      loadAll();
    } else {
      const [type, idx] = val.split(':');
      currentType = type;
      const data = getData(currentType);
      currentEntries = data.groups[+idx]?.entries || [];
    }
    currentIdx = 0;
    render();
  });

  rebuildGroupSelect();
}

export function rebuildGroupSelect() {
  $groupSelect.innerHTML = '';

  // 全部（成语）
  $groupSelect.appendChild(createOption('all', '全部成语'));

  // 按组
  const idiomData = getData('idiom');
  if (idiomData) {
    idiomData.groups.forEach((g, i) => {
      $groupSelect.appendChild(createOption(`idiom:${i}`, `成语·第${g.number}组 ${g.theme}`));
    });
  }

  // 实词组
  const wordData = getData('word');
  if (wordData) {
    wordData.groups.forEach((g, i) => {
      $groupSelect.appendChild(createOption(`word:${i}`, `实词·第${g.number}组 ${g.theme}`));
    });
  }

  // 默认加载全部成语
  loadAll();
  currentIdx = 0;
  render();
}

function loadAll() {
  const data = getData('idiom');
  currentEntries = data ? data.groups.flatMap(g => g.entries) : [];
  currentType = 'idiom';
}

function flip() {
  isFlipped = !isFlipped;
  $card.classList.toggle('flipped', isFlipped);
}

function go(delta) {
  if (currentEntries.length === 0) return;
  currentIdx = (currentIdx + delta + currentEntries.length) % currentEntries.length;
  isFlipped = false;
  $card.classList.remove('flipped');
  render();
}

function toggleMastered() {
  if (currentEntries.length === 0) return;
  const entry = currentEntries[currentIdx];
  if (isLearned(entry.id)) {
    unmarkLearned(entry.id);
  } else {
    markLearned(entry.id);
  }
  render();
  // 通知统计立即刷新
  window.dispatchEvent(new Event('stats-changed'));
  if (window.__refreshStats) window.__refreshStats();
}

function render() {
  if (currentEntries.length === 0) {
    $word.textContent = '暂无数据';
    $def.textContent = '';
    $ex.textContent = '';
    $sen.textContent = '';
    $counter.textContent = '0/0';
    return;
  }

  const entry = currentEntries[currentIdx];
  $word.textContent = entry.word;
  $def.textContent = entry.definition;
  $ex.textContent = entry.example || '';
  $sen.textContent = entry.sentiment || '';
  $counter.textContent = `第 ${currentIdx + 1}/${currentEntries.length} 张`;

  // 更新标记按钮
  if (isLearned(entry.id)) {
    $mark.textContent = '✅ 已掌握';
    $mark.classList.add('mastered');
  } else {
    $mark.textContent = '☐ 标为已掌握';
    $mark.classList.remove('mastered');
  }
}
