#!/usr/bin/env node
// 仓库源文件门禁（零依赖）。校验的是下面文档化的可移植子集，不是完整 YAML Parser。
// 用法: node scripts/validate.mjs [仓库根目录]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_LINES = 200;
export const MAX_DESCRIPTION = 160;
export const MAX_NAME = 64;

const ALLOWED_KEYS = new Set(['name', 'description', 'license', 'compatibility', 'metadata']);
const REQUIRED_KEYS = ['name', 'description'];
const RESERVED_PLAIN_START = /^[@`&*!|>{}[\],#%]/;
const YAML_TYPED_PLAIN = /^(?:~|null|Null|NULL|true|True|TRUE|false|False|FALSE|[-+]?(?:(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN)))$/;
const V1_DECORATORS = /@(?:LocalStorageLink|LocalStorageProp|StorageLink|StorageProp|InnerComponent|ObjectLink|Component|Observed|Provide|Consume|State|Prop|Track|Link|Watch)\b/g;

function normalize(raw) {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

// Node 的 readFileSync(..., 'utf8') 会把非法字节替换成 U+FFFD；源文件门禁必须拒绝而不是静默接受。
function readUtf8(file) {
  return normalize(new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file)));
}

function report(errors, file, line, message) {
  errors.push(`${file}:${line}: ${message}`);
}

function parseScalar(input, file, line, errors, label) {
  const fail = (message) => {
    report(errors, file, line, `${label}: ${message}`);
    return { ok: false };
  };
  const raw = input.trim();
  if (!raw) return fail('需要非空的单行字符串');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\t]/.test(raw)) return fail('不支持制表符或控制字符');

  if (raw[0] === '"') {
    let end = -1;
    for (let i = 1; i < raw.length; i++) {
      if (raw[i] === '\\') { i++; continue; }
      if (raw[i] === '"') { end = i; break; }
    }
    if (end === -1) return fail('双引号未闭合');
    const tail = raw.slice(end + 1);
    if (!/^(?:\s+#[^\n]*)?\s*$/.test(tail)) return fail('双引号结束后只能有空白或注释');
    try {
      const value = JSON.parse(raw.slice(0, end + 1));
      if (typeof value !== 'string') return fail('值必须是字符串');
      if (/[\u0000-\u001f\u007f]/.test(value)) return fail('字符串不能包含解码后的控制字符或换行');
      return { ok: true, value };
    } catch {
      return fail('双引号转义无效；仅支持 JSON 兼容转义');
    }
  }

  if (raw[0] === "'") {
    let end = -1;
    let value = '';
    for (let i = 1; i < raw.length; i++) {
      if (raw[i] !== "'") { value += raw[i]; continue; }
      if (raw[i + 1] === "'") { value += "'"; i++; continue; }
      end = i;
      break;
    }
    if (end === -1) return fail('单引号未闭合');
    const tail = raw.slice(end + 1);
    if (!/^(?:\s+#[^\n]*)?\s*$/.test(tail)) return fail('单引号结束后只能有空白或注释');
    return { ok: true, value };
  }

  if (RESERVED_PLAIN_START.test(raw) || /^(?:[-?:](?:\s|$)|\s)/.test(raw)) {
    return fail('纯量的起始指示符不受支持；请改用单行普通文本或加引号');
  }
  if (/:(?:\s|$)/.test(raw) || /(?:^|\s)#/.test(raw) || /^[-?:](?:\s|$)/.test(raw)) {
    return fail('未加引号的纯量包含 YAML 指示符（: 后空格、冒号结尾或注释符）；请移除，或用单行引号字符串包裹');
  }
  if (YAML_TYPED_PLAIN.test(raw)) return fail('YAML 会将此纯量解析为非字符串；如需文本请加引号');
  return { ok: true, value: raw };
}

function parseFrontmatter(text, file, errors) {
  const start = errors.length;
  const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n');
  if (lines[0] !== '---') {
    report(errors, file, 1, '缺少 frontmatter：第 1 行必须是 ---');
    return { ok: false, data: {} };
  }
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') { end = i; break; }
  }
  if (end === -1) {
    report(errors, file, 1, 'frontmatter 未闭合：缺少结束行 ---');
    return { ok: false, data: {} };
  }

  const data = {};
  const declared = new Set();
  const keyLines = new Map();
  let metadata = null;
  let metadataIndent = null;
  let metadataLine = 0;
  let metadataEmptyValue = false;

  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    if (line.includes('\t')) { report(errors, file, lineNo, 'frontmatter 不支持制表符缩进或控制字符'); continue; }
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    if (indent > 0) {
      if (!metadata) { report(errors, file, lineNo, '意外的缩进：仅 metadata 支持缩进映射，不支持多行值'); continue; }
      if (metadataIndent === null) metadataIndent = indent;
      if (indent !== metadataIndent) { report(errors, file, lineNo, `metadata 仅支持缩进 ${metadataIndent} 空格的扁平映射，不支持嵌套`); continue; }
      const child = line.trimStart();
      const cm = child.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/);
      if (!cm) { report(errors, file, lineNo, 'metadata 仅支持 key: value 标量映射，不支持列表或嵌套结构'); continue; }
      const mk = cm[1];
      const mr = cm[2] ?? '';
      if (!mr.trim()) { report(errors, file, lineNo, `metadata.${mk} 需要非空单行字符串；不支持嵌套映射或块值`); continue; }
      if (Object.hasOwn(metadata, mk)) { report(errors, file, lineNo, `metadata 键重复: ${mk}`); continue; }
      const parsed = parseScalar(mr, file, lineNo, errors, `metadata.${mk}`);
      if (parsed.ok && parsed.value.trim()) metadata[mk] = parsed.value;
      else {
        if (parsed.ok) report(errors, file, lineNo, `metadata.${mk} 需要非空的单行字符串`);
        metadata[mk] = null; // 保留键名，避免后续错误值被当成重复报告。
      }
      continue;
    }

    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/);
    if (!m) { metadata = null; report(errors, file, lineNo, '无法解析 frontmatter 行；需要顶格 key: value'); continue; }
    const key = m[1];
    const raw = m[2] ?? '';
    metadata = null;
    metadataIndent = null;
    if (!ALLOWED_KEYS.has(key)) {
      report(errors, file, lineNo, `不支持的字段 ${key}；只允许 name、description、license、compatibility、metadata（不要写宿主专有字段）`);
      continue;
    }
    if (declared.has(key)) { report(errors, file, lineNo, `frontmatter 字段重复: ${key}`); continue; }
    declared.add(key);
    keyLines.set(key, lineNo);
    if (key === 'metadata') {
      data.metadata = {};
      if (raw.trim()) {
        report(errors, file, lineNo, 'metadata 必须写成下一行起的扁平缩进映射，不支持内联值、列表或嵌套');
        continue;
      }
      metadata = data.metadata;
      metadataLine = lineNo;
      metadataEmptyValue = true;
      continue;
    }
    if (!raw.trim()) { report(errors, file, lineNo, `${key} 需要非空的单行字符串`); continue; }
    const parsed = parseScalar(raw, file, lineNo, errors, key);
    if (parsed.ok) data[key] = parsed.value;
  }

  if (metadataEmptyValue && Object.keys(data.metadata).length === 0) {
    report(errors, file, metadataLine, 'metadata 至少需要一个 key: value 标量条目');
  }
  for (const key of REQUIRED_KEYS) {
    if (!declared.has(key)) report(errors, file, 1, `缺少必填字段 ${key}`);
  }
  if (declared.has('name') && typeof data.name === 'string') {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.name)) report(errors, file, keyLines.get('name'), 'name 只允许小写字母、数字和单个连字符，且不能以连字符开头或结尾');
    if ([...data.name].length > MAX_NAME) report(errors, file, keyLines.get('name'), `name 超过 ${MAX_NAME} 字符预算`);
  }
  if (declared.has('description') && typeof data.description === 'string') {
    const length = [...data.description].length;
    if (!data.description.trim()) report(errors, file, keyLines.get('description'), 'description 不能为空白');
    else if (data.description !== data.description.trim()) report(errors, file, keyLines.get('description'), 'description 不能有首尾空白');
    if (length > MAX_DESCRIPTION) report(errors, file, keyLines.get('description'), `description 为 ${length} 个 Unicode 字符，超过仓库预算 ${MAX_DESCRIPTION}；前置平台与任务条件并合并同义触发词`);
  }
  for (const key of ['license', 'compatibility']) {
    if (declared.has(key) && typeof data[key] === 'string' && !data[key].trim()) report(errors, file, keyLines.get(key), `${key} 必须是非空字符串`);
  }
  return { ok: errors.length === start, data };
}

function inside(root, candidate) {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function maskCode(source) {
  let out = '';
  let state = 'code';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (state === 'code') {
      if (c === '/' && source[i + 1] === '/') { out += '  '; i++; state = 'line'; continue; }
      if (c === '/' && source[i + 1] === '*') { out += '  '; i++; state = 'block'; continue; }
      if (c === "'" || c === '"' || c === '`') { out += ' '; state = c; continue; }
      out += c;
    } else if (state === 'line') {
      if (c === '\n') { out += '\n'; state = 'code'; } else out += ' ';
    } else if (state === 'block') {
      if (c === '*' && source[i + 1] === '/') { out += '  '; i++; state = 'code'; }
      else out += c === '\n' ? '\n' : ' ';
    } else {
      if (c === '\\' && i + 1 < source.length) { out += '  '; i++; continue; }
      if (c === state || (c === '\n' && state !== '`')) { out += c === '\n' ? '\n' : ' '; state = 'code'; } else out += c === '\n' ? '\n' : ' ';
    }
  }
  return out;
}

function scanMarkdown(source, file, errors, { harmony = false, skillRoot = '' } = {}) {
  const lines = source.split('\n');
  if (source.endsWith('\n')) lines.pop();
  const blocked = new Set();
  const codeBlocks = [];
  let activeCode = null;
  let fence = null;
  let blocks = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    if (!fence) {
      const open = line.match(/^( {0,3})(`{3,}|~{3,})(.*)$/);
      if (open && !(open[2][0] === '`' && open[3].includes('`'))) {
        fence = { char: open[2][0], len: open[2].length, line: lineNo };
        activeCode = [];
        codeBlocks.push(activeCode);
        blocked.add(lineNo);
        blocks++;
        continue;
      }
    } else {
      const marker = (fence.char === '`' ? '`' : '~').repeat(fence.len);
      // 闭合围栏必须与开头同字符，且长度不少于开头。
      const close = new RegExp(`^ {0,3}${marker}+[ \\t]*$`);
      if (close.test(line)) {
        blocked.add(lineNo);
        fence = null;
        activeCode = null;
        continue;
      }
      blocked.add(lineNo);
      activeCode.push({ text: line, line: lineNo });
    }
  }
  if (fence) report(errors, file, fence.line, 'Markdown 代码围栏未闭合');

  if (harmony) {
    // 每个围栏独立屏蔽注释和字符串，避免跨代码块把下一块误当作注释或字符串。
    for (const code of codeBlocks) {
      const masked = maskCode(code.map((entry) => entry.text).join('\n')).split('\n');
      code.forEach((entry, index) => {
        for (const match of masked[index].matchAll(V1_DECORATORS)) {
          report(errors, file, entry.line, `HarmonyOS 新代码示例使用了 V1 装饰符 ${match[0]}；请改用 V2（本仓库约定，不是所有 API 版本的平台限制）`);
        }
      });
    }
  }
  const docDir = skillRoot ? dirname(join(skillRoot, ...file.split('/').slice(2))) : '';

  for (let i = 0; i < lines.length; i++) {
    if (blocked.has(i + 1)) continue;
    const line = lines[i];
    const lineNo = i + 1;
    const spans = [];
    for (let p = 0; p < line.length;) {
      if (line[p] !== '`') { p++; continue; }
      const begin = p;
      while (line[p] === '`') p++;
      const width = p - begin;
      let close = p;
      while (close < line.length) {
        if (line[close] !== '`') { close++; continue; }
        let runEnd = close;
        while (line[runEnd] === '`') runEnd++;
        if (runEnd - close === width) break;
        close = runEnd;
      }
      if (close >= line.length) break;
      spans.push({ begin, end: close + width, value: line.slice(p, close) });
      p = close + width;
    }

    for (const span of spans) {
      const token = span.value.trim().replace(/^\.\//, '');
      if (!token || token.endsWith('/') || /[<>{}*?\s\\]/.test(token)) continue;
      let target = null;
      if (token.startsWith('references/') || token.startsWith('scripts/')) {
        target = resolve(skillRoot, token);
        if (!inside(skillRoot, target)) {
          report(errors, file, lineNo, `引用路径越出技能目录: ${token}`);
          continue;
        }
      } else if (file.includes('/references/') && /^[A-Za-z0-9_.-]+\.md$/.test(token) && !/^(?:AGENTS|CLAUDE|GEMINI)\.md$/.test(token)) {
        target = resolve(docDir, token);
        if (!inside(skillRoot, target)) {
          report(errors, file, lineNo, `引用路径越出技能目录: ${token}`);
          continue;
        }
      }
      if (!target) continue;
      let exists = false;
      try { exists = existsSync(target) && statSync(target).isFile(); } catch { exists = false; }
      if (!exists) report(errors, file, lineNo, `引用的文件不存在或不是普通文件: ${token}`);
    }

    // 本地 Markdown 链接相对于所在文件；忽略行内代码、外链和锚点。
    let plain = line;
    for (const span of [...spans].sort((a, b) => b.begin - a.begin)) {
      plain = plain.slice(0, span.begin) + ' '.repeat(span.end - span.begin) + plain.slice(span.end);
    }
    for (const match of plain.matchAll(/!?\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      let raw = match[1].trim();
      if (raw.startsWith('<')) {
        const close = raw.indexOf('>');
        if (close === -1) continue;
        raw = raw.slice(1, close);
      } else {
        raw = raw.split(/\s+/)[0];
      }
      if (!raw || raw.startsWith('#') || raw.startsWith('//') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(raw)) continue;
      const pathOnly = raw.split(/[?#]/, 1)[0];
      let decoded;
      try { decoded = decodeURIComponent(pathOnly); } catch { decoded = pathOnly; }
      const target = resolve(docDir, decoded);
      if (!inside(skillRoot, target)) { report(errors, file, lineNo, `本地链接越出技能目录: ${raw}`); continue; }
      let exists = false;
      try { exists = existsSync(target); } catch { exists = false; }
      if (!exists) report(errors, file, lineNo, `本地链接目标不存在: ${raw}`);
    }
  }
  return { blocks, references: lines.filter((_, i) => !blocked.has(i + 1)).length };
}

function markdownFiles(root, rel = '') {
  const result = [];
  const directory = join(root, ...rel.split('/').filter(Boolean));
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const next = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...markdownFiles(root, next));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) result.push(next);
  }
  return result;
}

export function validateKit(root) {
  const errors = [];
  const skills = [];
  const stats = { skills: 0, references: 0, fencedBlocks: 0, totalDescriptionChars: 0, maxDescriptionChars: 0 };
  const kitRoot = resolve(root);
  const skillsDir = join(kitRoot, 'skills');
  let entries;
  try {
    entries = readdirSync(skillsDir, { withFileTypes: true });
  } catch (error) {
    report(errors, 'skills', 1, `无法读取技能源目录: ${error.message}`);
    return { ok: false, errors, skills, stats };
  }
  const directories = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const names = directories.filter((name) => existsSync(join(skillsDir, name, 'SKILL.md')));
  for (const dirName of directories) {
    if (!names.includes(dirName)) report(errors, `skills/${dirName}/SKILL.md`, 1, '技能目录缺少 SKILL.md');
  }
  if (names.length === 0) {
    report(errors, 'skills', 1, '未找到 skills/<name>/SKILL.md');
    return { ok: false, errors, skills, stats };
  }
  stats.skills = names.length;

  for (const dirName of names) {
    const skillRoot = join(skillsDir, dirName);
    const rel = posix.join('skills', dirName, 'SKILL.md');
    const file = join(skillRoot, 'SKILL.md');
    let source;
    try { source = readUtf8(file); } catch (error) {
      report(errors, rel, 1, `无法读取（需要有效的 UTF-8 文本）: ${error.message}`);
      continue;
    }
    const lineCount = source.split('\n').length - (source.endsWith('\n') ? 1 : 0);
    if (lineCount > MAX_LINES) report(errors, rel, MAX_LINES + 1, `SKILL.md 共 ${lineCount} 行，超过 ${MAX_LINES} 行预算；请将细节移至 references/`);
    const before = errors.length;
    const parsed = parseFrontmatter(source, rel, errors);
    const data = parsed.data;
    if (data.name !== undefined && data.name !== dirName) {
      report(errors, rel, 1, `name=${JSON.stringify(data.name)} 必须与目录名 ${JSON.stringify(dirName)} 一致`);
    }
    if (errors.length === before && parsed.ok) {
      skills.push({ name: dirName, description: data.description });
      stats.totalDescriptionChars += [...data.description].length;
      stats.maxDescriptionChars = Math.max(stats.maxDescriptionChars, [...data.description].length);
    }

    let docs;
    try { docs = markdownFiles(skillRoot); } catch (error) {
      report(errors, rel, 1, `无法遍历技能文档: ${error.message}`);
      continue;
    }
    for (const doc of docs) {
      const relDoc = posix.join('skills', dirName, ...doc.split('/'));
      let text;
      try { text = readUtf8(join(skillRoot, ...doc.split('/'))); } catch (error) {
        report(errors, relDoc, 1, `无法读取（需要有效的 UTF-8 文本）: ${error.message}`);
        continue;
      }
      if (doc !== 'SKILL.md') stats.references++;
      const result = scanMarkdown(text, relDoc, errors, { harmony: dirName === 'harmony-dev', skillRoot });
      stats.fencedBlocks += result.blocks;
    }
  }
  return { ok: errors.length === 0, errors, skills, stats };
}

export function main(argv = process.argv.slice(2), defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  if (argv.length > 1 || (argv.length === 1 && argv[0].startsWith('-'))) {
    console.error('[validate] 用法: node scripts/validate.mjs [仓库根目录]');
    return 1;
  }
  const root = argv.length === 1 ? resolve(argv[0]) : defaultRoot;
  let result;
  try { result = validateKit(root); } catch (error) {
    console.error(`[validate] 校验异常: ${error.message}`);
    return 1;
  }
  if (!result.ok) {
    for (const error of result.errors) console.error(`[validate] ${error}`);
    console.error(`[validate] 失败: ${result.errors.length} 个问题`);
    return 1;
  }
  const { skills, references, fencedBlocks, totalDescriptionChars, maxDescriptionChars } = result.stats;
  console.log(`[validate] 通过: ${skills} 个技能, ${references} 篇 references, ${fencedBlocks} 个代码围栏; description 共 ${totalDescriptionChars} 字符，最长 ${maxDescriptionChars}（预算 ${MAX_DESCRIPTION}）`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
