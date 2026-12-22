#!/usr/bin/env node
// 把 skills/ 同步到各 Agent 的技能目录。
// 用法:
//   node scripts/sync.mjs [--target <dir>] [--global] [--clean]
// 说明:
//   - 默认只同步项目级目录（target 默认为本目录）
//   - --global 额外安装到用户级目录（~/.agents/skills 等）
//   - 优先用符号链接/junction，失败时回退为拷贝
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync,
  rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const ti = argv.indexOf('--target');
const TARGET = ti !== -1 && argv[ti + 1] ? resolve(argv[ti + 1]) : KIT_ROOT;
const GLOBAL = argv.includes('--global');
const CLEAN = argv.includes('--clean');

if (!existsSync(TARGET) || !statSync(TARGET).isDirectory()) {
  console.error(`[sync] target 不存在: ${TARGET}`);
  process.exit(1);
}

const SKILLS_DIR = join(KIT_ROOT, 'skills');
const skills = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(SKILLS_DIR, d.name, 'SKILL.md')))
  .map((d) => d.name)
  .sort();

if (skills.length === 0) {
  console.error('[sync] 未找到 skills/<name>/SKILL.md');
  process.exit(1);
}

function readSkill(name) {
  const raw = readFileSync(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fm = {};
  if (m) {
    let key = null;
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (kv) {
        key = kv[1];
        fm[key] = kv[2].replace(/^["']|["']$/g, '');
      } else if (key && /^\s+/.test(line)) {
        fm[key] += ' ' + line.trim();
      }
    }
  }
  return { description: (fm.description || name).trim() };
}

const CURSOR_GLOBS = {
  'android-dev': '**/*.kt,**/*.kts,**/*.xml,**/libs.versions.toml',
  'harmony-dev': '**/*.ets,**/*.ts,**/module.json5,**/oh-package.json5,**/hvigorfile.ts',
  'kmp-cmp': '**/*.kt,**/*.kts,**/*.swift,**/libs.versions.toml',
};

function cleanDir(dir) {
  if (CLEAN && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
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

// 优先建立目录链接（Windows 用 junction，无需管理员权限），失败则拷贝
function linkOrCopy(src, dest) {
  if (existsSync(dest) || isSymlink(dest)) rmSync(dest, { recursive: true, force: true });
  mkdirSync(dirname(dest), { recursive: true });
  try {
    symlinkSync(src, dest, process.platform === 'win32' ? 'junction' : 'dir');
    return 'link';
  } catch {
    cpSync(src, dest, { recursive: true });
    return 'copy';
  }
}

// ---------- 1) 目标项目内的 skills/ 内容源 ----------
const targetSkills = join(TARGET, 'skills');
if (targetSkills !== SKILLS_DIR) {
  cleanDir(targetSkills);
  cpSync(SKILLS_DIR, targetSkills, { recursive: true });
  console.log(`[sync] skills/ -> ${targetSkills}`);
} else {
  console.log(`[sync] skills/ 已位于目标目录: ${targetSkills}`);
}

// ---------- 2) 项目级：各 Agent 技能目录（链接到 skills/<name>）----------
const projectDirs = [
  ['.agents/skills', '通用（Codex / Cursor / Gemini CLI / Cline / OpenCode 等）'],
  ['.claude/skills', 'Claude Code'],
  ['.workbuddy-ai/skills', 'WorkBuddy'],
  ['.trae/skills', 'Trae / Trae CN'],
];

for (const [rel, label] of projectDirs) {
  for (const name of skills) {
    linkOrCopy(join(targetSkills, name), join(TARGET, rel, name));
  }
  console.log(`[sync] ${rel}/ <- ${label}`);
}

// ---------- 3) Cursor rules + commands（指针）----------
for (const name of skills) {
  const { description } = readSkill(name);
  const globs = CURSOR_GLOBS[name];
  const rule = [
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
  writeIfChanged(join(TARGET, '.cursor', 'rules', `${name}.mdc`), rule);
  writeIfChanged(join(TARGET, '.cursor', 'commands', `${name}.md`),
    `# /${name}\n\n${description}\n\n读取并遵循 \`skills/${name}/SKILL.md\`。\n`);
}
console.log('[sync] .cursor/rules + .cursor/commands');

// ---------- 4) Gemini CLI commands ----------
for (const name of skills) {
  const { description } = readSkill(name);
  const toml = [
    `description = ${JSON.stringify(description)}`,
    'prompt = """',
    `读取并遵循 \`skills/${name}/SKILL.md\`（含 references/ 与 scripts/）。`,
    '用户补充要求: {{args}}',
    '"""',
    '',
  ].join('\n');
  writeIfChanged(join(TARGET, '.gemini', 'commands', `${name}.toml`), toml);
}
console.log('[sync] .gemini/commands');

// ---------- 5) 指针文件（缺失时写入）----------
for (const [file, content] of Object.entries({ 'CLAUDE.md': '@AGENTS.md\n', 'GEMINI.md': '@AGENTS.md\n' })) {
  const p = join(TARGET, file);
  if (!existsSync(p)) {
    writeFileSync(p, content, 'utf8');
    console.log(`[sync] 写入 ${file}`);
  }
}
if (!existsSync(join(TARGET, 'AGENTS.md'))) {
  cpSync(join(KIT_ROOT, 'AGENTS.md'), join(TARGET, 'AGENTS.md'));
  console.log('[sync] 写入 AGENTS.md（请按目标项目修改目录与命令）');
} else if (TARGET !== KIT_ROOT) {
  console.log('[sync] AGENTS.md 已存在，保留原内容');
}

// ---------- 6) 全局安装（--global）----------
if (GLOBAL) {
  const home = homedir();
  const canonicalRoot = join(home, '.agents', 'skills');
  mkdirSync(canonicalRoot, { recursive: true });

  // 规范副本放 ~/.agents/skills
  for (const name of skills) {
    const dest = join(canonicalRoot, name);
    if (existsSync(dest) || isSymlink(dest)) rmSync(dest, { recursive: true, force: true });
    cpSync(join(SKILLS_DIR, name), dest, { recursive: true });
  }
  console.log(`[sync] 全局: ~/.agents/skills/ (${skills.length} 个 skill 副本)`);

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
    for (const name of skills) {
      linkOrCopy(join(canonicalRoot, name), join(home, rel, name));
    }
    console.log(`[sync] 全局: ~/${rel}/ <- ${label}`);
  }
}

console.log(`[sync] 完成: target=${TARGET}${GLOBAL ? ', global=on' : ''}, skills=${skills.join(', ')}`);
