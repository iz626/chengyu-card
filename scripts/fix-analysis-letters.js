/**
 * fix-analysis-letters.js
 * 修正解析文本中的选项字母，使其与 quiz.options 实际顺序一致
 *
 * 可独立运行: node scripts/fix-analysis-letters.js
 * 也可被其他脚本 import 调用 fixAnalysisLetters()
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const norm = s => s.replace(/[\s（）()]/g, '');

/**
 * 修正 data 中所有 quiz.analysis 的字母引用与 correct 字段，
 * 使它们与 quiz.options 的实际顺序一致。
 * 返回修正统计。
 */
export function fixAnalysisLetters(data) {
  let letterFix = 0, correctFix = 0, unmatched = [];

  for (const group of data.groups) {
    for (const entry of group.entries) {
      if (!entry.quiz || !entry.quiz.analysis) continue;
      const quiz = entry.quiz;
      const options = quiz.options;

      for (const a of quiz.analysis) {
        // 修正 detail 中的 "X选项"成语"" 字母
        const re = /([A-D])选项"([^"]+)"/g;
        a.detail = a.detail.replace(re, (full, letter, idiom) => {
          let idx = options.indexOf(idiom);
          if (idx === -1) {
            const n = norm(idiom);
            idx = options.findIndex(o => norm(o) === n);
          }
          if (idx === -1) { unmatched.push(`${quiz.source}: 找不到 ${idiom}`); return full; }
          const correctLetter = 'ABCD'[idx];
          if (correctLetter !== letter) letterFix++;
          return correctLetter + '选项"' + idiom + '"';
        });

        // 修正 correct 字段
        const cw = quiz.correctWord;
        if (cw) {
          let cIdx = options.indexOf(cw);
          if (cIdx === -1) {
            const n = norm(cw);
            cIdx = options.findIndex(o => norm(o) === n);
          }
          if (cIdx >= 0) {
            const correctLetter = 'ABCD'[cIdx];
            if (a.correct !== correctLetter) { correctFix++; a.correct = correctLetter; }
          }
        }
      }
    }
  }

  return { letterFix, correctFix, unmatched };
}

// ─── 独立运行时自动执行 ───
const isMain = process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const DATA_PATH = 'D:/626/code/chengyu-card/data/idioms.json';
  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));
  const { letterFix, correctFix, unmatched } = fixAnalysisLetters(data);
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`✅ 修正字母引用 ${letterFix} 处，correct 字段 ${correctFix} 处`);
  if (unmatched.length) {
    console.log('⚠️ 无法匹配的引用:');
    unmatched.forEach(u => console.log('  ' + u));
  }
}
