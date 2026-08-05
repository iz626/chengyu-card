/**
 * browse.js — 浏览模式
 */
import { getData, isLearned } from './data.js';
import { createOption } from './ui.js';

const $list = document.getElementById('entryList');
const $groupSelect = document.getElementById('groupSelect');
const $dataType = document.getElementById('dataTypeSelect');

let currentType = 'idiom';
let currentGroupIdx = 0;

export function init() {
  $dataType.addEventListener('change', () => {
    currentType = $dataType.value;
    currentGroupIdx = 0;
    refresh();
  });
  $groupSelect.addEventListener('change', () => {
    currentGroupIdx = +$groupSelect.value;
    renderList();
  });
  refresh();
}

function refresh() {
  const data = getData(currentType);
  if (!data) return;

  // 填充组选择器
  $groupSelect.innerHTML = '';
  data.groups.forEach((g, i) => {
    $groupSelect.appendChild(createOption(i, `第${g.number}组 ${g.theme}（${g.entries.length}）`));
  });
  $groupSelect.value = currentGroupIdx;
  renderList();
}

function renderList() {
  const data = getData(currentType);
  if (!data) return;
  const group = data.groups[currentGroupIdx];
  if (!group) { $list.innerHTML = '<p style="padding:20px;text-align:center;color:var(--text-3)">暂无数据</p>'; return; }

  $list.innerHTML = '';
  for (const entry of group.entries) {
    const div = document.createElement('div');
    div.className = 'entry-card' + (isLearned(entry.id) ? ' learned' : '');
    div.innerHTML = `
      <div class="entry-word">
        ${entry.word}
        ${entry.sentiment ? `<span class="entry-badge ${sentimentClass(entry.sentiment)}">${entry.sentiment}</span>` : ''}
      </div>
      <div class="entry-def">${entry.definition}</div>
    `;
    div.addEventListener('click', () => showDetail(entry));
    $list.appendChild(div);
  }
}

function sentimentClass(s) {
  if (s.includes('褒')) return 'pos';
  if (s.includes('贬')) return 'neg';
  return 'neu';
}

// ─── 详情弹窗 ──────────────────────────────────────────

const $modal = document.getElementById('detailModal');
const $mClose = document.getElementById('modalClose');
const $mWord = document.getElementById('modalWord');
const $mDef = document.getElementById('modalDefinition');
const $mExs = document.getElementById('modalExamples');
const $mSen = document.getElementById('modalSentiment');
const $mBackdrop = document.querySelector('.modal-backdrop');

function showDetail(entry) {
  $mWord.textContent = entry.word;
  $mDef.textContent = entry.definition;
  $mSen.textContent = entry.sentiment ? `感情色彩：${entry.sentiment}` : '';

  // 例句（原始数据只存了一条，显示即可）
  $mExs.innerHTML = '';
  if (entry.example) {
    const div = document.createElement('div');
    div.className = 'modal-example-item';
    div.textContent = entry.example;
    $mExs.appendChild(div);
  }

  $modal.classList.add('open');
}

$mClose.addEventListener('click', () => $modal.classList.remove('open'));
$mBackdrop.addEventListener('click', () => $modal.classList.remove('open'));
