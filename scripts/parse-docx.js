/**
 * parse-docx.js
 * 从 docx 文件中解析成语和实词数据，输出结构化 JSON
 *
 * Usage: node scripts/parse-docx.js
 */

import mammoth from 'mammoth';
import fs from 'fs';
import path from 'path';

const UPPER_PATH = 'D:/626/code/temp_chengyu_upper.docx';
const LOWER_PATH = 'D:/626/code/temp_chengyu_lower.docx';
const DATA_DIR = 'D:/626/code/chengyu-card/data';

// ─── HTML 工具 ───────────────────────────────────────────

async function htmlFromFile(filePath) {
  const result = await mammoth.convertToHtml({ path: filePath });
  return result.value.replace(/<img[^>]*>/g, '');
}

function extractParagraphs(html) {
  const out = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    // 跳过纯锚点/TOC链接段落
    const raw = m[1].trim();
    if (/^(<a\s[^>]*>)*\s*(<a\s[^>]*>)*\s*$/.test(raw)) continue;
    let text = raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/​/g, '')
      .trim();
    if (text) out.push(text);
  }
  return out;
}

// ─── 文本工具 ────────────────────────────────────────────

function cleanDef(text) {
  return text
    .replace(/（[^）]*(?:褒|贬|中性|常用)[^）]*）/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickSentiment(text) {
  const m = text.match(/（([^）]*(?:褒义|贬义|中性)[^）]*)）/);
  return m ? m[1] : null;
}

// ─── 核心：单次遍历解析 ─────────────────────────────────

/**
 * 一组段落 → { groups, quizzes }
 * groups: [{ number, theme, type, entries: [{ id, word, definition, example, sentiment, quiz }] }]
 * quizzes: [{ title, question, options: [{label,text}] }]
 */
function parseSection(paragraphs, sectionType) {
  const groups = [];
  let group = null;
  let entry = null;
  let state = 'idle'; // idle | def | example

  const flushEntry = () => {
    if (entry && group) {
      entry.definition = cleanDef(entry.definition);
      group.entries.push(entry);
    }
    entry = null;
    state = 'idle';
  };

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];

    // ── 组标题 ──
    const gm = p.match(/【第(.+?)组】(.+?)（(\d+)个）/);
    if (gm) {
      flushEntry();
      group = { number: gm[1], theme: gm[2].trim(), expectedCount: +gm[3], type: sectionType, entries: [] };
      groups.push(group);
      continue;
    }

    // ── 跳过段落标题 ──
    if (/^\d+\.\d+\s/.test(p)) { flushEntry(); continue; }

    // ── 跳过 "例题N" 标题行 ──
    if (/^例题\d+/.test(p)) { flushEntry(); continue; }

    // ── 跳过非组内内容 ──
    if (!group) continue;

    // ── 新词条 ✎ ──
    if (p.includes('✎')) {
      flushEntry();
      entry = {
        word: p.replace(/✎/g, '').replace(/\s+/g, '').trim(),
        definition: '',
        example: '',
        sentiment: null,
        quiz: null,
      };
      state = 'def';
      continue;
    }

    if (!entry) continue;

    // ── 例句 ──
    if (p.startsWith('【例】')) {
      if (!entry.example) entry.example = p.slice(3).trim();
      state = 'example';
      continue;
    }

    // ── 独立感情色彩行 ──
    if (/^（[^）]*(?:褒义|贬义|中性)[^）]*）$/.test(p.trim())) {
      entry.sentiment = p.replace(/[（）]/g, '').trim();
      continue;
    }

    // ── 定义累积 ──
    if (state === 'def') {
      entry.definition += (entry.definition ? '' : '') + p;
      if (!entry.sentiment) entry.sentiment = pickSentiment(p);
      continue;
    }
  }
  flushEntry();

  // 过滤空组
  return groups.filter(g => g.entries.length > 0);
}

// ─── 真题解析 ────────────────────────────────────────────

function parseQuizzes(paragraphs) {
  const quizzes = [];
  let i = 0;
  while (i < paragraphs.length) {
    const p = paragraphs[i];
    if (!/^例题\d+/.test(p)) { i++; continue; }

    const title = p;
    const qParts = [];
    const optLines = [];
    let j = i + 1;

    while (j < paragraphs.length
      && !/^例题\d+/.test(paragraphs[j])
      && !/^【第.*组】/.test(paragraphs[j])
      && !/^\d+\.\d+\s/.test(paragraphs[j])) {
      const line = paragraphs[j];
      if (/^[A-D][．.]/.test(line)) {
        optLines.push(line);
      } else if (!/^(依次)?填入/.test(line)) {
        qParts.push(line);
      }
      j++;
    }

    // 解析选项 (一行可能含多个: "A．xxx\tB．xxx")
    const options = [];
    for (const line of optLines) {
      for (const part of line.split(/\t+/)) {
        const om = part.trim().match(/^([A-D])[．.]\s*(.+)$/);
        if (om) options.push({ label: om[1], text: om[2].trim() });
      }
    }

    if (options.length >= 2) {
      quizzes.push({ title, question: qParts.join(''), options });
    }
    i = j;
  }
  return quizzes;
}

/**
 * 把真题关联到对应词条（记录选项，正确答案稍后标注）
 */
function linkQuizzes(groups, quizzes) {
  const byWord = new Map();
  for (const g of groups) for (const e of g.entries) byWord.set(e.word, e);

  for (const q of quizzes) {
    for (const opt of q.options) {
      const entry = byWord.get(opt.text);
      if (entry && !entry.quiz) {
        entry.quiz = {
          question: q.question,
          options: q.options.map(o => o.text),
          source: q.title,
        };
      }
    }
  }
}

// ─── ID 分配 ─────────────────────────────────────────────

function assignIds(groups, prefix) {
  let n = 1;
  for (const g of groups) for (const e of g.entries) e.id = `${prefix}_${String(n++).padStart(4, '0')}`;
}

// ─── 主流程 ──────────────────────────────────────────────

async function main() {
  console.log('🀄 成语卡片数据解析器');
  console.log('════════════════════════\n');

  fs.mkdirSync(DATA_DIR, { recursive: true });

  // ── 读取 HTML ──
  const upperHtml = await htmlFromFile(UPPER_PATH);
  const lowerHtml = await htmlFromFile(LOWER_PATH);

  const upperParas = extractParagraphs(upperHtml);
  const lowerParas = extractParagraphs(lowerHtml);

  console.log(`上册段落: ${upperParas.length}`);
  console.log(`下册段落: ${lowerParas.length}`);

  // ── 分段: 成语篇 / 实词篇 ──
  function splitSections(paras) {
    const sections = [];
    let cur = null;
    for (const p of paras) {
      if (p === '高频成语篇') {
        if (cur) sections.push(cur);
        cur = { type: 'idiom', paras: [] };
        continue;
      }
      if (p === '高频实词篇') {
        if (cur) sections.push(cur);
        cur = { type: 'word', paras: [] };
        continue;
      }
      if (cur) cur.paras.push(p);
    }
    if (cur) sections.push(cur);
    return sections;
  }

  const upperSections = splitSections(upperParas);
  const lowerSections = splitSections(lowerParas);

  // ── 解析各 section ──
  let idiomGroups = [];
  let wordGroups = [];

  for (const sec of upperSections) {
    const groups = parseSection(sec.paras, sec.type);
    const quizzes = parseQuizzes(sec.paras);
    linkQuizzes(groups, quizzes);
    if (sec.type === 'idiom') idiomGroups.push(...groups);
    else wordGroups.push(...groups);
    console.log(`  上册 [${sec.type}] → ${groups.length} 组`);
  }

  for (const sec of lowerSections) {
    const groups = parseSection(sec.paras, sec.type);
    const quizzes = parseQuizzes(sec.paras);
    linkQuizzes(groups, quizzes);
    if (sec.type === 'idiom') idiomGroups.push(...groups);
    else wordGroups.push(...groups);
    console.log(`  下册 [${sec.type}] → ${groups.length} 组`);
  }

  // ── 分配 ID ──
  assignIds(idiomGroups, 'cy');
  assignIds(wordGroups, 'wc');

  // ── 构建输出 ──
  const idiomData = {
    name: '高频成语',
    groups: idiomGroups,
    stats: { totalGroups: idiomGroups.length, totalEntries: idiomGroups.reduce((s, g) => s + g.entries.length, 0) },
  };
  const wordData = {
    name: '高频实词',
    groups: wordGroups,
    stats: { totalGroups: wordGroups.length, totalEntries: wordGroups.reduce((s, g) => s + g.entries.length, 0) },
  };

  // ── 写出 JSON ──
  const idiomPath = path.join(DATA_DIR, 'idioms.json');
  const wordPath = path.join(DATA_DIR, 'words.json');
  fs.writeFileSync(idiomPath, JSON.stringify(idiomData, null, 2), 'utf-8');
  fs.writeFileSync(wordPath, JSON.stringify(wordData, null, 2), 'utf-8');

  console.log('\n════════════════════════');
  console.log(`✅ 成语: ${idiomData.stats.totalGroups} 组, ${idiomData.stats.totalEntries} 词条 → ${idiomPath}`);
  console.log(`✅ 实词: ${wordData.stats.totalGroups} 组, ${wordData.stats.totalEntries} 词条 → ${wordPath}`);

  // 打印前3个成语做验证
  console.log('\n── 验证: 前3个成语 ──');
  for (const g of idiomGroups.slice(0, 1)) {
    for (const e of g.entries.slice(0, 3)) {
      console.log(`  ${e.id} ${e.word}: ${e.definition.slice(0, 40)}…`);
      console.log(`    例: ${e.example.slice(0, 50)}…`);
      console.log(`    色彩: ${e.sentiment || '(无)'}`);
    }
  }
  console.log('\n── 验证: 前3个实词 ──');
  for (const g of wordGroups.slice(0, 1)) {
    for (const e of g.entries.slice(0, 3)) {
      console.log(`  ${e.id} ${e.word}: ${e.definition.slice(0, 40)}…`);
    }
  }
}

main().catch(err => { console.error('❌ 解析失败:', err); process.exit(1); });
