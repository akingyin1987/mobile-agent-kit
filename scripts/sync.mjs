#!/usr/bin/env node
// 把通过校验的 skills/ 同步到各 Agent 的技能目录。
// 用法:
//   node scripts/sync.mjs [--target <dir>] [--global] [--clean]
//   node scripts/sync.mjs --check [--target <dir>]
// 说明:
//   - 默认只同步项目级目录（target 默认为本目录）；写前必须通过源文件校验
//   - --global 额外安装到用户级目录（~/.agents/skills 等），不参与 --check
//   - 优先用符号链接/junction，失败时回退为拷贝
//   - --check 只读比较已管理的产物，不创建目录、不修复；有漂移时退出码为 1
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync,
  realpathSync, rmSync, rmdirSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateKit } from './validate.mjs';

const CURSOR_GLOBS = {
  'android-dev': '**/*.kt,**/*.kts,**/*.xml,**/libs.versions.toml',
  'harmony-dev': '**/*.ets,**/*.ts,**/module.json5,**/oh-package.json5,**/hvigorfile.ts',
  'kmp-cmp': '**/*.kt,**/*.kts,**/*.swift,**/libs.versions.toml',
};

const PROJECT_DIRS = [
  ['.agents/skills', '通用（Codex / Cursor / Gemini CLI / Cline / OpenCode 等）'],
  ['.claude/skills', 'Claude Code'],
  ['.workbuddy-ai/skills', 'WorkBuddy'],
  ['.trae/skills', 'Trae / Trae CN'],
];

const POINTERS = { 'CLAUDE.md': '@AGENTS.md\n', 'GEMINI.md': '@AGENTS.md\n' };

const USAGE = '用法: node scripts/sync.mjs [--target <dir>] [--global] [--clean]\n      node scripts/sync.mjs --check [--target <dir>]';

export function parseArgs(argv) {
  const options = { check: false, global: false, clean: false, target: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') options.check = true;
    else if (arg === '--global') options.global = true;
    else if (arg === '--clean') options.clean = true;
    else if (arg === '--target') {
      const value = argv[++i];
      if (value === undefined || !value.trim() || value.startsWith('--')) throw new Error(`--target 需要一个目录参数\n${USAGE}`);
      options.target = value;
    } else {
      throw new Error(`未知参数: ${arg}\n${USAGE}`);
    }
  }
  if (options.check && options.global) throw new Error(`--check 不支持 --global：尚未提供用户级目录的漂移检查\n${USAGE}`);
  return options;
}

// 与 writeIfChanged / Cursor rules 的现行布局对应，实际写和 --check 共用这些纯函数。
export function expectedRule(name, description) {
  const globs = CURSOR_GLOBS[name];
  return [
    '---',
    `description: ${JSON.stringify(description)}`,
    ...(globs ? [`globs: ${globs}`] : []),
    'alwaysApply: false',
    '---',
    '',
    `读取并遵循 \`skills/${name}/SKILL.md\`（含其 references/ 与 scripts/）。`,
    `该 skill 的 references 位于 \`skills/${name}/references/\`。`,
    '',
  ].join('\n');
}

export function expectedCursorCommand(name, description) {
  return `# /${name}\n\n${description}\n\n读取并遵循 \`skills/${name}/SKILL.md\`。\n`;
}

export function expectedGeminiCommand(name, description) {
  return [
    `description = ${JSON.stringify(description)}`,
    'prompt = """',
    `读取并遵循 \`skills/${name}/SKILL.md\`（含 references/ 与 scripts/）。`,
    '用户补充要求: {{args}}',
    '"""',
    '',
  ].join('\n');
}

// 仅移除目录项/链接本身，绝不递归进入链接目标。Windows 的 rmSync(recursive) 对悬空 junction 会失败，因此链接单独处理。
function removeEntry(path) {
  let entry;
  try { entry = lstatSync(path); } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  if (entry.isSymbolicLink()) {
    if (process.platform === 'win32') rmdirSync(path);
    else unlinkSync(path);
  } else {
    rmSync(path, { recursive: true, force: true });
  }
}

function samePath(a, b) {
  const left = process.platform === 'win32' ? a.toLowerCase() : a;
  const right = process.platform === 'win32' ? b.toLowerCase() : b;
  return left === right;
}

function readTree(root) {
  const files = new Map();
  const irregular = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      const key = rel ? `${rel}/${entry.name}` : entry.name;
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) irregular.push(`${key}（不应是符号链接）`);
      else if (stat.isDirectory()) walk(path, key);
      else if (stat.isFile()) files.set(key, readFileSync(path));
      else irregular.push(`${key}（不是普通文件）`);
    }
  };
  walk(root, '');
  return { files, irregular };
}

function compareTree(expectedRoot, actualRoot, label, issues) {
  let expected, actual;
  try { expected = readTree(expectedRoot); } catch (error) {
    issues.push({ path: expectedRoot, reason: `无法读取期望内容（${label}）: ${error.message}` });
    return;
  }
  try {
    const stat = lstatSync(actualRoot);
    if (stat.isSymbolicLink()) {
      issues.push({ path: actualRoot, reason: `应为内容副本，但实际是符号链接（${label}）` });
      return;
    }
    if (!stat.isDirectory()) {
      issues.push({ path: actualRoot, reason: `应为目录副本，但实际不是目录（${label}）` });
      return;
    }
    actual = readTree(actualRoot);
  } catch (error) {
    issues.push({ path: actualRoot, reason: error.code === 'ENOENT' ? `缺失（${label}）` : `无法读取（${label}）: ${error.message}` });
    return;
  }
  for (const item of actual.irregular) issues.push({ path: join(actualRoot, item.split('（')[0]), reason: `副本含不支持的文件类型: ${item}` });
  const keys = new Set([...expected.files.keys(), ...actual.files.keys()]);
  for (const key of [...keys].sort()) {
    const wanted = expected.files.get(key);
    const found = actual.files.get(key);
    const full = join(actualRoot, ...key.split('/'));
    if (!wanted) issues.push({ path: full, reason: `源副本中有多余文件（${label}）` });
    else if (!found) issues.push({ path: full, reason: `缺失文件（${label}）` });
    else if (!wanted.equals(found)) issues.push({ path: full, reason: `文件内容与内容源不一致（${label}）` });
  }
}

function compareFile(file, expected, label, issues) {
  let stat;
  try { stat = lstatSync(file); } catch (error) {
    if (error.code === 'ENOENT') { issues.push({ path: file, reason: `缺失（${label}）` }); return; }
    issues.push({ path: file, reason: `无法读取（${label}）: ${error.message}` }); return;
  }
  if (!stat.isFile()) { issues.push({ path: file, reason: `不是普通文件（${label}）` }); return; }
  let actual;
  try { actual = readFileSync(file); } catch (error) {
    issues.push({ path: file, reason: `无法读取（${label}）: ${error.message}` }); return;
  }
  if (!actual.equals(Buffer.from(expected, 'utf8'))) {
    issues.push({ path: file, reason: `内容与期望不一致（${label}）；请从 skills/ 重新同步，不要手改生成文件` });
  }
}

// 只读检查。返回问题列表；目标树不会被修改。
export function collectDrift({ root, target, skills }) {
  const issues = [];
  const targetSkills = join(target, 'skills');
  const sourceSkills = join(root, 'skills');
  let same = false;
  try { same = samePath(realpathSync(target), realpathSync(root)); } catch { same = false; }
  let canonicalOk = true;

  if (!same) {
    const before = issues.length;
    compareTree(sourceSkills, targetSkills, '目标项目的 skills/ 内容副本', issues);
    canonicalOk = issues.length === before;
  }
  let sourceEntries = null;
  try { sourceEntries = readdirSync(sourceSkills, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch (error) {
    issues.push({ path: sourceSkills, reason: `无法读取内容源: ${error.message}` });
    canonicalOk = false;
  }

  for (const { name } of skills) {
    const expectedRoot = join(sourceSkills, name);
    if (same && !sourceEntries?.includes(name)) {
      issues.push({ path: expectedRoot, reason: '技能源目录缺失' });
      continue;
    }
    for (const [rel] of PROJECT_DIRS) {
      const entry = join(target, ...rel.split('/'), name);
      let stat;
      try { stat = lstatSync(entry); } catch (error) {
        issues.push({ path: entry, reason: error.code === 'ENOENT' ? '缺失技能链接或副本' : `无法读取技能条目: ${error.message}` });
        continue;
      }
      if (stat.isSymbolicLink()) {
        // 项目级链接由 sync 指向目标项目的 skills/<name>；它与源内容的字节一致性由上方 compareTree 校验。
        let expectedReal = null;
        if (canonicalOk) {
          try { expectedReal = realpathSync(join(targetSkills, name)); } catch {
            issues.push({ path: entry, reason: '目标 skills/ 中缺少可访问的技能目录，无法验证链接' });
            continue;
          }
        }
        let actualReal;
        try { actualReal = realpathSync(entry); } catch {
          issues.push({ path: entry, reason: canonicalOk ? '悬空符号链接，链接目标不可访问' : '无法验证链接：目标 skills/ 内容源缺失或不一致' });
          continue;
        }
        if (expectedReal && !samePath(actualReal, expectedReal)) {
          issues.push({ path: entry, reason: `链接指向错误的目标: ${actualReal}；期望 ${expectedReal}` });
        } else if (!expectedReal && !canonicalOk) {
          issues.push({ path: entry, reason: '无法验证链接：目标 skills/ 内容源缺失或不一致' });
        }
      } else if (stat.isDirectory()) {
        // 链接不可用时的合法回退：实际拷贝也必须有完全一致的内容。
        if (canonicalOk) compareTree(expectedRoot, entry, 'Agent 目录中的技能副本', issues);
      } else {
        issues.push({ path: entry, reason: '既不是目录链接也不是目录副本（普通文件或其它类型）' });
      }
    }
  }

  for (const { name, description } of skills) {
    const rules = join(target, '.cursor', 'rules', `${name}.mdc`);
    compareFile(rules, expectedRule(name, description), 'Cursor rule', issues);
    compareFile(join(target, '.cursor', 'commands', `${name}.md`), expectedCursorCommand(name, description), 'Cursor command', issues);
    compareFile(join(target, '.gemini', 'commands', `${name}.toml`), expectedGeminiCommand(name, description), 'Gemini command', issues);
  }
  for (const [file, content] of Object.entries(POINTERS)) {
    compareFile(join(target, file), content, `${file} 应仅为 @AGENTS.md 导入指针`, issues);
  }
  if (!same) {
    const agents = join(target, 'AGENTS.md');
    let ok = false;
    try { ok = lstatSync(agents).isFile(); } catch { ok = false; }
    if (!ok) issues.push({ path: agents, reason: '缺失项目入口 AGENTS.md（已有用户版本会保留，不强制比较）' });
  }
  return issues;
}

export function run(argv = process.argv.slice(2), defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  let options;
  try { options = parseArgs(argv); } catch (error) { console.error(`[sync] ${error.message}`); return 1; }
  const KIT_ROOT = defaultRoot;
  const TARGET = options.target === null ? KIT_ROOT : resolve(options.target);
  const GLOBAL = options.global;
  const CLEAN = options.clean;
  const SKILLS_DIR = join(KIT_ROOT, 'skills');

  // 同步和检查共用同一个源文件门禁；失败时在第一次写入前退出。
  let validation;
  try { validation = validateKit(KIT_ROOT); } catch (error) {
    console.error(`[sync] 源文件校验异常，已停止：${error.message}`);
    return 1;
  }
  if (!validation.ok) {
    for (const error of validation.errors) console.error(`[sync] 源文件错误: ${error}`);
    console.error('[sync] 源文件校验失败，未写入任何目标文件');
    return 1;
  }
  const skillNames = validation.skills.map((skill) => skill.name);

  try {
    if (!existsSync(TARGET) || !statSync(TARGET).isDirectory()) {
      console.error(`[sync] target 不存在或不是目录: ${TARGET}`);
      return 1;
    }
  } catch (error) {
    console.error(`[sync] 无法读取 target ${TARGET}: ${error.message}`);
    return 1;
  }

  if (options.check) {
    let issues;
    try { issues = collectDrift({ root: KIT_ROOT, target: TARGET, skills: validation.skills }); } catch (error) {
      console.error(`[sync] 检查异常: ${error.message}`);
      return 1;
    }
    if (issues.length > 0) {
      for (const issue of issues) console.error(`[sync] 漂移: ${issue.path}: ${issue.reason}`);
      let realTarget = TARGET;
      try { realTarget = realpathSync(TARGET); } catch { /* 上方已检查可读 */ }
      let same = false;
      try { same = samePath(realTarget, realpathSync(KIT_ROOT)); } catch { same = false; }
      const hint = `node scripts/sync.mjs${same ? '' : ` --target "${TARGET}"`}`;
      console.error(`[sync] 发现 ${issues.length} 处漂移；未修改任何文件。修复: ${hint}`);
      return 1;
    }
    console.log(`[sync] 检查通过: target=${TARGET}, skills=${skillNames.length}`);
    return 0;
  }

  function writeIfChanged(file, content) {
    if (existsSync(file) && readFileSync(file, 'utf8') === content) return false;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content, 'utf8');
    return true;
  }

  function isSymlink(p) {
    try {
      return lstatSync(p).isSymbolicLink();
    } catch {
      return false;
    }
  }

  function treeMatches(src, dest) {
    try {
      const expected = readTree(src);
      const stat = lstatSync(dest);
      if (stat.isSymbolicLink() || !stat.isDirectory() || expected.irregular.length > 0) return false;
      const actual = readTree(dest);
      if (actual.irregular.length > 0 || expected.files.size !== actual.files.size) return false;
      for (const [key, bytes] of expected.files) {
        if (!actual.files.get(key)?.equals(bytes)) return false;
      }
      return true;
    } catch { return false; }
  }

  // 优先建立目录链接（Windows 用 junction，无需管理员权限），失败则拷贝。
  // 已正确链接或已有完整副本时不动它，避免无意义的删除重建。
  function linkOrCopy(src, dest) {
    if (isSymlink(dest)) {
      try {
        if (samePath(realpathSync(dest), realpathSync(src))) return 'link';
      } catch { /* 悬空或错误链接，下面重建 */ }
    } else if (existsSync(dest)) {
      let stat;
      try { stat = lstatSync(dest); } catch { stat = null; }
      if (stat?.isDirectory() && treeMatches(src, dest)) return 'copy';
    }
    removeEntry(dest);
    mkdirSync(dirname(dest), { recursive: true });
    try {
      symlinkSync(src, dest, process.platform === 'win32' ? 'junction' : 'dir');
      return 'link';
    } catch {
      cpSync(src, dest, { recursive: true });
      return 'copy';
    }
  }

  // 让目标项目的 skills/ 精确镜像内容源：删除已过时的条目，保留未变化文件的 mtime。
  function mirrorDirectory(src, dest) {
    let stat = null;
    try { stat = lstatSync(dest); } catch { stat = null; }
    if (stat && (stat.isSymbolicLink() || !stat.isDirectory())) removeEntry(dest);
    mkdirSync(dest, { recursive: true });
    const source = readdirSync(src, { withFileTypes: true });
    const expectedNames = new Set(source.map((entry) => entry.name));
    for (const entry of readdirSync(dest, { withFileTypes: true })) {
      if (!expectedNames.has(entry.name)) removeEntry(join(dest, entry.name));
    }
    for (const entry of source) {
      const from = join(src, entry.name);
      const to = join(dest, entry.name);
      if (entry.isDirectory()) {
        mirrorDirectory(from, to);
      } else if (entry.isFile()) {
        let same = false;
        try {
          const current = lstatSync(to);
          same = current.isFile() && readFileSync(to).equals(readFileSync(from));
        } catch { same = false; }
        if (!same) {
          removeEntry(to);
          cpSync(from, to);
        }
      } else {
        // 技能包约定只包含普通文件和目录；遇到链接也仅复制链接本身。
        removeEntry(to);
        cpSync(from, to, { verbatimSymlinks: true });
      }
    }
  }

  // ---------- 1) 目标项目内的 skills/ 内容源 ----------
  const targetSkills = join(TARGET, 'skills');
  let sameSource = false;
  try { sameSource = samePath(realpathSync(TARGET), realpathSync(KIT_ROOT)); } catch { sameSource = targetSkills === SKILLS_DIR; }
  if (!sameSource) {
    // 镜像本身会删除过期条目并保留相同文件；用户要求清理时先移除已知的旧 skills 目录项。
    if (CLEAN) removeEntry(targetSkills);
    mirrorDirectory(SKILLS_DIR, targetSkills);
    console.log(`[sync] skills/ -> ${targetSkills}`);
  } else {
    console.log(`[sync] skills/ 已位于目标目录: ${targetSkills}`);
  }

  // ---------- 2) 项目级：各 Agent 技能目录（链接到 skills/<name>）----------
  for (const [rel, label] of PROJECT_DIRS) {
    for (const name of skillNames) {
      linkOrCopy(join(targetSkills, name), join(TARGET, rel, name));
    }
    console.log(`[sync] ${rel}/ <- ${label}`);
  }

  // ---------- 3) Cursor rules + commands（指针）----------
  for (const { name, description } of validation.skills) {
    writeIfChanged(join(TARGET, '.cursor', 'rules', `${name}.mdc`), expectedRule(name, description));
    writeIfChanged(join(TARGET, '.cursor', 'commands', `${name}.md`), expectedCursorCommand(name, description));
  }
  console.log('[sync] .cursor/rules + .cursor/commands');

  // ---------- 4) Gemini CLI commands ----------
  for (const { name, description } of validation.skills) {
    writeIfChanged(join(TARGET, '.gemini', 'commands', `${name}.toml`), expectedGeminiCommand(name, description));
  }
  console.log('[sync] .gemini/commands');

  // ---------- 5) 指针文件（缺失时写入）----------
  for (const [file, content] of Object.entries(POINTERS)) {
    const p = join(TARGET, file);
    if (!existsSync(p) && !isSymlink(p)) {
      writeIfChanged(p, content);
      console.log(`[sync] 写入 ${file}`);
    }
  }
  if (!existsSync(join(TARGET, 'AGENTS.md'))) {
    cpSync(join(KIT_ROOT, 'AGENTS.md'), join(TARGET, 'AGENTS.md'));
    console.log('[sync] 写入 AGENTS.md（请按目标项目修改目录与命令）');
  } else if (!sameSource) {
    console.log('[sync] AGENTS.md 已存在，保留原内容');
  }

  // ---------- 6) 全局安装（--global）----------
  if (GLOBAL) {
    const home = homedir();
    const canonicalRoot = join(home, '.agents', 'skills');
    mkdirSync(canonicalRoot, { recursive: true });

    // 规范副本放 ~/.agents/skills
    for (const name of skillNames) {
      const dest = join(canonicalRoot, name);
      removeEntry(dest);
      cpSync(join(SKILLS_DIR, name), dest, { recursive: true });
    }
    console.log(`[sync] 全局: ~/.agents/skills/ (${skillNames.length} 个 skill 副本)`);

    // 其它 Agent 的全局目录：父目录存在才安装
    const globalAgents = [
      ['.claude/skills', 'Claude Code'],
      ['.workbuddy-ai/skills', 'WorkBuddy'],
      ['.workbuddy/skills', 'WorkBuddy (legacy)'],
      ['.trae/skills', 'Trae'],
      ['.trae-cn/skills', 'Trae CN'],
    ];
    for (const [rel, label] of globalAgents) {
      const homeDir = join(home, rel.split('/')[0]);
      if (!existsSync(homeDir)) {
        console.log(`[sync] 全局跳过 ~/${rel}（未检测到 ${label}）`);
        continue;
      }
      for (const name of skillNames) {
        linkOrCopy(join(canonicalRoot, name), join(home, rel, name));
      }
      console.log(`[sync] 全局: ~/${rel}/ <- ${label}`);
    }
  }

  console.log(`[sync] 完成: target=${TARGET}${GLOBAL ? ', global=on' : ''}, skills=${skillNames.join(', ')}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run();
}
