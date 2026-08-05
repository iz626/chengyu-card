/**
 * quiz.js — 测试模式（4选1）
 *
 * 策略 C: 有真题用真题（填空+成语选项）, 无真题自动生成（成语+释义选项）
 */
import { getAllEntries, getData, recordQuiz } from './data.js';

const $word = document.getElementById('quizWord');
const $progress = document.getElementById('quizProgress');
const $question = document.getElementById('quizQuestion');
const $options = document.getElementById('quizOptions');
const $result = document.getElementById('quizResult');
const $analysis = document.getElementById('quizAnalysis');
const $skip = document.getElementById('quizSkip');
const $next = document.getElementById('quizNext');

let pool = [];
let quizPool = [];    // 有真题的条目
let normalPool = [];  // 无真题的条目
let poolIdx = 0;
let answered = false;

export function init() {
  $skip.addEventListener('click', nextQuestion);
  $next.addEventListener('click', nextQuestion);
  rebuild();
}

export function rebuild() {
  const idioms = getAllEntries('idiom');
  const words = getAllEntries('word');
  const all = [...idioms, ...words];

  // 分流: 有真题的 vs 无真题的
  const withQuiz = all.filter(e => e.quiz && e.quiz.options && e.quiz.options.length >= 2);
  // 真题去重：同一道题（相同 source）只保留一次，避免重复出现
  quizPool = [...new Map(withQuiz.map(e => [e.quiz.source, e])).values()];
  normalPool = all.filter(e => !e.quiz || !e.quiz.options || e.quiz.options.length < 2);

  shuffle(quizPool);
  shuffle(normalPool);

  // 均匀混合：按剩余比例随机决定下一题是真题还是普通题，
  // 保证真题散布在整个池子中，不会出现"开头全是真题、结尾全是普通题"
  pool = [];
  let qi = 0, ni = 0;
  while (qi < quizPool.length || ni < normalPool.length) {
    const remainingQuiz = quizPool.length - qi;
    const remainingNormal = normalPool.length - ni;
    const takeQuiz = qi < quizPool.length &&
      (ni >= normalPool.length || Math.random() < remainingQuiz / (remainingQuiz + remainingNormal));
    if (takeQuiz) pool.push(quizPool[qi++]);
    else pool.push(normalPool[ni++]);
  }

  poolIdx = 0;
  renderQuestion();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

// ─── 渲染 ──────────────────────────────────────────────

function renderQuestion() {
  if (pool.length === 0) return;
  answered = false;
  $next.style.display = 'none';
  $result.textContent = '';
  $skip.style.display = '';
  $analysis.classList.remove('show');
  $analysis.innerHTML = '';

  const entry = pool[poolIdx % pool.length];
  $progress.textContent = `${poolIdx + 1} / ${pool.length}`;

  if (entry.quiz && entry.quiz.options.length >= 2) {
    renderQuizQuestion(entry);
  } else {
    renderDefQuestion(entry);
  }
}

/**
 * 真题模式: 显示填空语境 + 成语选项
 *
 * 选项保持原题顺序（不 shuffle），这样解析中的 A/B/C/D 字母与选项一一对应。
 * 正确答案取数据中标记的真实考试答案 quiz.correctWord。
 */
function renderQuizQuestion(entry) {
  const quiz = entry.quiz;

  // 真题模式不需要显示成语（用户在阅读语境答题），清空顶部
  $word.textContent = '';

  // 显示题目语境
  $question.textContent = quiz.question || '选择最恰当的成语填入横线处：';

  // 收集所有成语条目用于生成干扰项
  const allIdioms = getAllEntries('idiom');

  // 构建选项: 保持原题顺序，不足 4 个时补充干扰项
  let optionWords = [...quiz.options];
  if (optionWords.length < 4) {
    const correctSet = new Set(optionWords);
    const extras = allIdioms
      .filter(e => !correctSet.has(e.word))
      .sort(() => Math.random() - 0.5)
      .slice(0, 4 - optionWords.length)
      .map(e => e.word);
    optionWords.push(...extras);
  }

  // 正确答案 = 数据中标记的真实考试答案
  const correctWord = quiz.correctWord || entry.word;
  const correctIdx = optionWords.indexOf(correctWord);

  // 如果正确答案不在选项中（异常情况），回退到释义模式
  if (correctIdx === -1) {
    renderDefQuestion(entry);
    return;
  }

  // 保持原顺序渲染，解析字母与选项一一对应
  renderOptions(optionWords, correctIdx, entry);
}

/**
 * 释义模式: 显示成语 + 4 个释义选项（自动生成干扰项）
 */
function renderDefQuestion(entry) {
  $word.textContent = entry.word;
  $question.textContent = '选择正确的释义：';

  const optionTexts = generateDistractors(entry);
  const correctIdx = 0; // 正确答案始终在 index 0

  // 打乱选项
  const indices = optionTexts.map((_, i) => i);
  shuffle(indices);
  const shuffled = indices.map(i => optionTexts[i]);
  const shuffledCorrect = indices.indexOf(correctIdx);

  renderOptions(shuffled, shuffledCorrect, entry);
}

function renderOptions(optionTexts, correctIdx, entry) {
  $options.innerHTML = '';
  optionTexts.forEach((text, i) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-option';
    btn.textContent = `${'ABCD'[i]}. ${text}`;
    btn.addEventListener('click', () => selectOption(i, correctIdx, entry, btn));
    $options.appendChild(btn);
  });
}

/**
 * 自动生成释义干扰项:
 * 正确答案 + 同组2个 + 其他组1个
 */
function generateDistractors(entry) {
  const correct = entry.definition;
  const distractors = new Set();

  const all = [...getAllEntries('idiom'), ...getAllEntries('word')];

  // 找同组
  let sameGroup = [];
  for (const data of [getData('idiom'), getData('word')]) {
    if (!data) continue;
    for (const g of data.groups) {
      if (g.entries.some(e => e.id === entry.id)) {
        sameGroup = g.entries.filter(e => e.id !== entry.id);
        break;
      }
    }
    if (sameGroup.length > 0) break;
  }

  // 同组取 2 个
  const shuffledSame = [...sameGroup].sort(() => Math.random() - 0.5);
  for (const e of shuffledSame) {
    if (distractors.size >= 2) break;
    if (e.definition && e.definition !== correct) distractors.add(e.definition);
  }

  // 其他组取 1 个
  const others = all.filter(e => e.id !== entry.id && !distractors.has(e.definition));
  const shuffledOthers = others.sort(() => Math.random() - 0.5);
  for (const e of shuffledOthers) {
    if (distractors.size >= 3) break;
    if (e.definition) distractors.add(e.definition);
  }

  // 填充
  while (distractors.size < 3) {
    distractors.add('（无合适选项）');
  }

  return [correct, ...distractors];
}

function selectOption(selected, correct, entry, btnEl) {
  if (answered) return;
  answered = true;
  $skip.style.display = 'none';
  $next.style.display = '';

  const allBtns = $options.querySelectorAll('.quiz-option');
  allBtns.forEach(b => b.classList.add('disabled'));

  if (selected === correct) {
    btnEl.classList.add('correct');
    $result.textContent = '✅ 正确！';
    $result.style.color = 'var(--success)';
    recordQuiz(true);
  } else {
    btnEl.classList.add('wrong');
    allBtns[correct].classList.add('correct');
    $result.textContent = `❌ 正确答案是 ${'ABCD'[correct]}`;
    $result.style.color = 'var(--error)';
    recordQuiz(false);
  }

  // 显示解析
  showAnalysis(entry, correct);
}

// ─── 解析展示 ──────────────────────────────────────────

function showAnalysis(entry, correctIdx) {
  if (entry.quiz && entry.quiz.analysis) {
    showQuizAnalysis(entry);
  } else {
    showDefAnalysis(entry, correctIdx);
  }
}

/**
 * 真题解析：展示 AI 生成的详细解析
 */
function showQuizAnalysis(entry) {
  const quiz = entry.quiz;
  if (!quiz.analysis || quiz.analysis.length === 0) return;

  let html = '';

  // 来源
  if (quiz.source) {
    html += `<div class="analysis-source">📝 ${quiz.source}</div>`;
  }

  // 每空解析
  for (const a of quiz.analysis) {
    html += `<div class="analysis-blank">${a.blank}：${a.context}</div>`;
    html += `<div class="analysis-detail">${a.detail}</div>`;
  }

  $analysis.innerHTML = html;
  $analysis.classList.add('show');
}

/**
 * 释义题解析：规则拼接
 */
function showDefAnalysis(entry, correctIdx) {
  const allOptions = $options.querySelectorAll('.quiz-option');
  const correctText = allOptions[correctIdx]?.textContent?.replace(/^[A-D]\.\s*/, '') || entry.definition;

  let html = `<div class="analysis-blank">「${entry.word}」的释义</div>`;
  html += `<div class="analysis-detail">`;
  html += `<span class="correct-mark">✅ ${'ABCD'[correctIdx]}.</span> ${correctText}`;
  html += `</div>`;

  // 展示其他选项对应的成语
  const allEntries = [...getAllEntries('idiom'), ...getAllEntries('word')];
  html += `<div style="margin-top:8px;font-size:12px;color:var(--text-3)">`;
  for (let i = 0; i < allOptions.length; i++) {
    if (i === correctIdx) continue;
    const text = allOptions[i]?.textContent?.replace(/^[A-D]\.\s*/, '') || '';
    // 找到这个释义对应的成语
    const matchEntry = allEntries.find(e => e.definition === text);
    if (matchEntry) {
      html += `${'ABCD'[i]}. "${matchEntry.word}"的释义<br>`;
    }
  }
  html += `</div>`;

  $analysis.innerHTML = html;
  $analysis.classList.add('show');
}

function nextQuestion() { poolIdx++; renderQuestion(); }
