/**
 * ui.js — 通用 UI 工具
 */

/** 创建 <option> 元素 */
export function createOption(value, text) {
  const opt = document.createElement('option');
  opt.value = value;
  opt.textContent = text;
  return opt;
}
