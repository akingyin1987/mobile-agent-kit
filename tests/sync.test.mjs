import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  readlinkSync, realpathSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_NAMES = ['android-dev', 'harmony-dev', 'kmp-cmp', 'mobile-review', 'mobile-verify', 'mobile-workflow'];
const DIRS = ['.agents/skills', '.claude/skills', '.workbuddy-ai/skills', '.trae/skills'];
const SCRIPT = join(REPO, 'scripts', 'sync.mjs');

function tempDir(t, label = 'sync') {
  const dir = mkdtempSync(join(tmpdir(), `mobile-agent-kit-${label}-`));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function cli(script, args, options = {}) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', ...options });
  return { ...result, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

// 独立复制的真实 skill 作为 fixture 源，不改动仓库。
function makeKit(t) {
  const root = tempDir(t, 'kit');
  for (const rel of ['scripts/sync.mjs', 'scripts/validate.mjs', 'AGENTS.md', 'package.json']) cpSync(join(REPO, rel), join(root, rel));
  cpSync(join(REPO, 'skills'), join(root, 'skills'), { recursive: true });
  return root;
}

function syncFor(t, kit, target, extra = []) {
  const result = cli(join(kit, 'scripts', 'sync.mjs'), ['--target', target, ...extra]);
  assert.equal(result.status, 0, result.output);
  return result;
}

function checkFor(t, kit, target, extra = []) {
  return cli(join(kit, 'scripts', 'sync.mjs'), ['--check', '--target', target, ...extra]);
}

// 完整观察目标：条目类型、链接实际目标/原始 reparse 目标、文件内容、mtime。--check 前后必须完全相等。
function snapshot(root) {
  const entries = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = relative(root, full).split('\\').join('/');
      const stat = lstatSync(full);
      let content = null;
      let link = null;
      if (stat.isSymbolicLink()) {
        link = readlinkSync(full);
        try { content = `<link:${realpathSync(full)}>`; } catch { content = '<dangling>'; }
      } else if (stat.isDirectory()) {
        entries[rel] = { type: 'dir', mtimeMs: stat.mtimeMs };
        walk(full);
        continue;
      } else if (stat.isFile()) {
        content = readFileSync(full).toString('base64');
      } else {
        content = '<special>';
      }
      entries[rel] = { type: stat.isSymbolicLink() ? 'link' : stat.isFile() ? 'file' : 'other', link, content, mtimeMs: stat.mtimeMs, size: stat.size };
    }
  };
  walk(root);
  return entries;
}

function assertUnchanged(before, root, message) {
  assert.deepEqual(snapshot(root), before, message);
}

function removeEntry(path) {
  let stat;
  try { stat = lstatSync(path); } catch { return; }
  // Windows 上 rmSync 无法移除悬空 junction；测试夹具也只移除链接本身。
  if (stat.isSymbolicLink() && process.platform === 'win32') rmdirSync(path);
  else if (stat.isSymbolicLink()) unlinkSync(path);
  else rmSync(path, { recursive: true, force: true });
}

test('真实 CLI 同步到空临时项目：6 份源副本、24 个技能条目、12 Cursor、6 Gemini、指针；重复同步幂等', (t) => {
  const target = tempDir(t, 'target');
  const beforeTarget = snapshot(target);
  // 先确认只读检查面对空目标会失败，且不补建任何东西；通过校验的真实 kit 用于后续写。
  const notSynced = childCheck();
  assert.equal(notSynced.status, 1);
  assert.match(notSynced.stderr, /漂移:/);
  assert.match(notSynced.stderr, /node scripts\/sync\.mjs/);
  assertUnchanged(beforeTarget, target, '空目标运行 --check 前后必须不变');

  function childCheck() { return checkFor(t, REPO, target); }

  // 若当前环境不允许 junction，仍会走合法拷贝分支，因此类型通过实际 lstat 判断。
  const first = syncFor(t, REPO, target);
  assert.match(first.stdout, /\[sync\] skills\/ ->/);
  assert.match(first.stdout, /skills=android-dev, harmony-dev, kmp-cmp, mobile-review, mobile-verify, mobile-workflow/);
  assert.equal(existsSync(join(target, 'skills')), true);
  assert.deepEqual(readdirSync(join(target, 'skills')).sort(), SKILL_NAMES);
  for (const name of SKILL_NAMES) {
    // 副本应与真实源逐文件相同。
    const compare = (src, dest) => {
      for (const entry of readdirSync(src, { withFileTypes: true })) {
        const a = join(src, entry.name);
        const b = join(dest, entry.name);
        if (entry.isDirectory()) compare(a, b);
        else assert.equal(readFileSync(a).equals(readFileSync(b)), true, b);
      }
    };
    compare(join(REPO, 'skills', name), join(target, 'skills', name));
  }
  let links = 0;
  let copies = 0;
  for (const rel of DIRS) {
    assert.equal(existsSync(join(target, rel)), true);
    for (const name of SKILL_NAMES) {
      const entry = join(target, rel, name);
      const stat = lstatSync(entry);
      if (stat.isSymbolicLink()) {
        links++;
        assert.equal(realpathSync(entry), realpathSync(join(target, 'skills', name)));
      } else {
        copies++;
        assert.equal(stat.isDirectory(), true);
        assert.equal(readFileSync(join(entry, 'SKILL.md')).equals(readFileSync(join(target, 'skills', name, 'SKILL.md'))), true);
      }
    }
  }
  assert.equal(links + copies, DIRS.length * SKILL_NAMES.length);
  assert.equal(links % SKILL_NAMES.length, 0, '同一平台通常全部链接或全部拷贝');

  for (const name of SKILL_NAMES) {
    const source = readFileSync(join(REPO, 'skills', name, 'SKILL.md'), 'utf8');
    const description = JSON.parse(readFileSync(join(target, '.cursor', 'rules', `${name}.mdc`), 'utf8').match(/^description: (.+)$/m)[1]);
    assert.equal(source.includes(`description: ${description}`), true, '适配层必须使用共享解析器得到的原值');
    const rule = readFileSync(join(target, '.cursor', 'rules', `${name}.mdc`), 'utf8');
    assert.match(rule, /^---\ndescription: ".*"/);
    assert.equal(rule.includes('alwaysApply: false'), true);
    assert.equal(rule.includes(`读取并遵循 \`skills/${name}/SKILL.md\``), true);
    if (['android-dev', 'harmony-dev', 'kmp-cmp'].includes(name)) assert.match(rule, /^globs: \*\*\/\*\./m);
    else assert.equal(/^globs:/m.test(rule), false);
    const command = readFileSync(join(target, '.cursor', 'commands', `${name}.md`), 'utf8');
    assert.equal(command, `# /${name}\n\n${description}\n\n读取并遵循 \`skills/${name}/SKILL.md\`。\n`);
    const gemini = readFileSync(join(target, '.gemini', 'commands', `${name}.toml`), 'utf8');
    assert.equal(JSON.parse(gemini.split('\n')[0].slice('description = '.length)), description);
    assert.match(gemini, /prompt = """\n读取并遵循 .*\n用户补充要求: \{\{args\}\}\n"""\n$/);
    assert.equal(existsSync(join(target, '.cursor', 'rules', `${name}.mdc`)), true);
    assert.equal(existsSync(join(target, '.cursor', 'commands', `${name}.md`)), true);
    assert.equal(existsSync(join(target, '.gemini', 'commands', `${name}.toml`)), true);
  }
  assert.equal(existsSync(join(target, '.cursor', 'rules', 'other.mdc')), false);
  assert.equal(readFileSync(join(target, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  assert.equal(readFileSync(join(target, 'GEMINI.md'), 'utf8'), '@AGENTS.md\n');
  assert.equal(readFileSync(join(target, 'AGENTS.md'), 'utf8'), readFileSync(join(REPO, 'AGENTS.md'), 'utf8'));

  // 再次检查必须只读通过。
  const beforeCheck = snapshot(target);
  const ok = checkFor(t, REPO, target);
  assert.equal(ok.status, 0, ok.output);
  assert.equal(ok.stderr, '');
  assert.match(ok.stdout, /\[sync\] 检查通过: target=.*, skills=6/);
  assertUnchanged(beforeCheck, target, '检查通过时不得改文件或 mtime');

  // 重复同步：已有期望文件、正确链接/副本、源副本不应被无意义重写。
  const beforeSecond = snapshot(target);
  const second = syncFor(t, REPO, target);
  assert.match(second.stdout, /\[sync\] 完成:/);
  assert.doesNotMatch(second.stdout, /\[sync\] 写入 CLAUDE\.md/);
  assertUnchanged(beforeSecond, target, '第二次同步应幂等');
});

test('项目级用户文件保留；源 skills 目标自身可同步与检查', (t) => {
  const target = tempDir(t, 'owned');
  writeFileSync(join(target, 'AGENTS.md'), '# 用户项目规范\n', 'utf8');
  mkdirSync(join(target, '.cursor', 'rules'), { recursive: true });
  writeFileSync(join(target, '.cursor', 'rules', 'custom.mdc'), 'keep me\n', 'utf8');
  writeFileSync(join(target, '.cursor', 'rules', 'android-dev.mdc'), 'stale\n', 'utf8');
  syncFor(t, REPO, target);
  assert.equal(readFileSync(join(target, 'AGENTS.md'), 'utf8'), '# 用户项目规范\n');
  assert.equal(readFileSync(join(target, '.cursor', 'rules', 'custom.mdc'), 'utf8'), 'keep me\n');
  const checked = checkFor(t, REPO, target);
  assert.equal(checked.status, 0, checked.output);

  // 已存在的用户 CLAUDE/GEMINI 入口不会被覆盖；--check 对不是期望导入指针的文件报告漂移。
  const custom = tempDir(t, 'owned-pointers');
  writeFileSync(join(custom, 'AGENTS.md'), '# custom project\n', 'utf8');
  writeFileSync(join(custom, 'CLAUDE.md'), '用户自己的 Claude 入口\n', 'utf8');
  writeFileSync(join(custom, 'GEMINI.md'), '用户自己的 Gemini 入口\n', 'utf8');
  syncFor(t, REPO, custom);
  assert.equal(readFileSync(join(custom, 'AGENTS.md'), 'utf8'), '# custom project\n');
  assert.equal(readFileSync(join(custom, 'CLAUDE.md'), 'utf8'), '用户自己的 Claude 入口\n');
  assert.equal(readFileSync(join(custom, 'GEMINI.md'), 'utf8'), '用户自己的 Gemini 入口\n');
  const customCheck = checkFor(t, REPO, custom);
  assert.equal(customCheck.status, 1);
  assert.match(customCheck.stderr, /CLAUDE\.md: 内容与期望不一致/);
  assert.match(customCheck.stderr, /GEMINI\.md: 内容与期望不一致/);
  syncFor(t, REPO, custom);
  assert.equal(readFileSync(join(custom, 'CLAUDE.md'), 'utf8'), '用户自己的 Claude 入口\n');

  // 带 --target 指向本 kit 的同一路径（包括 Windows 大小写/分隔符形式）走“不自我复制”分支。
  const kit = makeKit(t);
  const before = snapshot(kit);
  const self = cli(join(kit, 'scripts', 'sync.mjs'), ['--target', join(kit, '.')]);
  assert.equal(self.status, 0, self.output);
  assert.match(self.stdout, /skills\/ 已位于目标目录:/);
  const selfCheck = cli(join(kit, 'scripts', 'sync.mjs'), ['--check', '--target', join(kit, '.')]);
  assert.equal(selfCheck.status, 0, selfCheck.output);
  assert.deepEqual(snapshot(join(kit, 'skills')), Object.fromEntries(Object.entries(before).filter(([key]) => key.startsWith('skills/')).map(([key, value]) => [key.slice('skills/'.length), value])));
});

test('源校验在任何写入之前：坏 description 或 V1 示例被拒，空目标与已有旧产物均保持原样', (t) => {
  for (const mutate of [
    (kit) => {
      const file = join(kit, 'skills', 'android-dev', 'SKILL.md');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/^description: .*$/m, `description: ${'长'.repeat(161)}`), 'utf8');
    },
    (kit) => {
      const file = join(kit, 'skills', 'harmony-dev', 'references', 'arkts.md');
      writeFileSync(file, readFileSync(file, 'utf8') + '\n```arkts\n@Component\nstruct Bad { @State n: number = 0 }\n```\n', 'utf8');
    },
  ]) {
    const kit = makeKit(t);
    mutate(kit);
    const emptyTarget = tempDir(t, 'blocked-empty');
    const emptyBefore = snapshot(emptyTarget);
    const blocked = cli(join(kit, 'scripts', 'sync.mjs'), ['--target', emptyTarget]);
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /\[sync\] 源文件错误:/);
    assert.match(blocked.stderr, /未写入任何目标文件/);
    assert.equal(blocked.stdout, '');
    assertUnchanged(emptyBefore, emptyTarget, '校验失败后甚至不得创建 skills 或链接');
    const blockedCheck = checkFor(t, kit, emptyTarget);
    assert.equal(blockedCheck.status, 1);
    assert.match(blockedCheck.stderr, /\[sync\] 源文件错误:/);
    assertUnchanged(emptyBefore, emptyTarget, '--check 校验失败也不得写入');

    // 已有产物（含用户创建的错误内容、断链和历史标记）也不能因一次无效 sync 被改写或部分更新。
    const old = tempDir(t, 'blocked-existing');
    syncFor(t, REPO, old);
    writeFileSync(join(old, '.cursor', 'rules', 'android-dev.mdc'), 'sentinel-old-rule\n', 'utf8');
    writeFileSync(join(old, 'CLAUDE.md'), 'sentinel-pointer\n', 'utf8');
    removeEntry(join(old, '.gemini', 'commands', 'harmony-dev.toml'));
    const oldBefore = snapshot(old);
    const failedAgain = cli(join(kit, 'scripts', 'sync.mjs'), ['--target', old, '--clean']);
    assert.equal(failedAgain.status, 1);
    assert.match(failedAgain.stderr, /源文件校验失败/);
    assertUnchanged(oldBefore, old, '失败同步必须原样保留旧产物');
    assert.equal(cli(join(kit, 'scripts', 'validate.mjs'), [kit]).status, 1);
  }
});

test('参数严格校验：未知参数、--target 缺值、--check --global 均非零且不写入', (t) => {
  const target = tempDir(t, 'args');
  const before = snapshot(target);
  for (const args of [
    ['--target'],
    ['--target', '--clean'],
    ['--target', ''],
    ['--unknown'],
    ['positional'],
    ['--check', '--global'],
    ['--global', '--check'],
    ['--global', '--target'],
    ['--target', target, 'extra'],
  ]) {
    const result = cli(SCRIPT, args);
    assert.equal(result.status, 1, args.join(' '));
    assert.ok(result.stderr.length > 0, args.join(' '));
  }
  assertUnchanged(before, target, '非法参数不得改动目标');
  // 不存在的 target 明确失败。
  const missing = cli(SCRIPT, ['--target', join(target, 'does-not-exist')]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /target 不存在/);
  assert.equal(existsSync(join(target, 'does-not-exist')), false);
  const targetFile = join(target, 'plain-file.txt');
  writeFileSync(targetFile, 'x', 'utf8');
  const fileTarget = cli(SCRIPT, ['--target', targetFile]);
  assert.equal(fileTarget.status, 1);
  assert.match(fileTarget.stderr, /target 不存在或不是目录/);
  assert.equal(readFileSync(targetFile, 'utf8'), 'x');
});

function expectDrift(t, kit, target, pattern, label) {
  const before = snapshot(target);
  const result = checkFor(t, kit, target);
  assert.equal(result.status, 1, `${label}: ${result.output}`);
  assert.match(result.stderr, new RegExp(pattern), `${label}: ${result.output}`);
  assert.match(result.stderr, /未修改任何文件/);
  assert.match(result.stderr, /修复: node scripts\/sync\.mjs --target "/);
  assertUnchanged(before, target, `${label}: --check 必须完全只读（类型、内容、mtime）`);
  return result;
}

test('--check 检出 stale/missing 的 Cursor、Gemini 与指针文件，并保持树原样', (t) => {
  const target = tempDir(t, 'drift-adapters');
  syncFor(t, REPO, target);
  writeFileSync(join(target, '.cursor', 'rules', 'android-dev.mdc'), 'stale\n', 'utf8');
  expectDrift(t, REPO, target, 'android-dev\\.mdc.*内容与期望不一致', 'stale Cursor rule');
  syncFor(t, REPO, target);
  writeFileSync(join(target, '.cursor', 'commands', 'kmp-cmp.md'), 'stale\n', 'utf8');
  expectDrift(t, REPO, target, 'kmp-cmp\\.md.*内容与期望不一致', 'stale Cursor command');
  syncFor(t, REPO, target);
  removeEntry(join(target, '.gemini', 'commands', 'harmony-dev.toml'));
  expectDrift(t, REPO, target, 'harmony-dev\\.toml.*缺失', 'missing Gemini command');
  syncFor(t, REPO, target);
  writeFileSync(join(target, '.gemini', 'commands', 'harmony-dev.toml'), 'description = "wrong"\n', 'utf8');
  expectDrift(t, REPO, target, 'harmony-dev\\.toml.*内容与期望不一致', 'dirty Gemini command');
  syncFor(t, REPO, target);
  removeEntry(join(target, 'CLAUDE.md'));
  expectDrift(t, REPO, target, 'CLAUDE\\.md.*缺失', 'missing CLAUDE pointer');
  syncFor(t, REPO, target);
  writeFileSync(join(target, 'GEMINI.md'), '# extra user content\n', 'utf8');
  expectDrift(t, REPO, target, 'GEMINI\\.md.*内容与期望不一致', 'dirty GEMINI pointer');
  removeEntry(join(target, 'GEMINI.md'));
  syncFor(t, REPO, target);
  removeEntry(join(target, 'AGENTS.md'));
  expectDrift(t, REPO, target, 'AGENTS\\.md.*缺失项目入口', 'missing AGENTS');
  syncFor(t, REPO, target);
  // 自定义但现有内容仍需与指针一致才算项目入口检查通过；已有自定义 AGENTS.md 则保留。
  writeFileSync(join(target, 'AGENTS.md'), '# custom project\n', 'utf8');
  const ok = checkFor(t, REPO, target);
  assert.equal(ok.status, 0, ok.output);
});

test('--check 验证链接/副本的真实指向和内容：悬空、错目标、普通文件、源副本缺失/脏/额外文件', (t) => {
  const kit = makeKit(t);
  const target = tempDir(t, 'drift-links');
  syncFor(t, kit, target);
  const entry = join(target, '.claude', 'skills', 'android-dev');

  // 删除目标项目内容副本中的文件：无法信任其指向的链接，应报错。
  const mirrored = join(target, 'skills', 'android-dev', 'references', 'compose.md');
  const saved = readFileSync(mirrored);
  removeEntry(mirrored);
  expectDrift(t, kit, target, 'references[/\\\\]compose\\.md.*缺失文件', 'missing mirrored source');
  writeFileSync(mirrored, saved);
  assert.equal(checkFor(t, kit, target).status, 0);

  writeFileSync(mirrored, Buffer.concat([saved, Buffer.from('\n// local change', 'utf8')]));
  expectDrift(t, kit, target, 'references[/\\\\]compose\\.md.*内容与内容源不一致', 'dirty mirrored source');
  writeFileSync(mirrored, saved);
  writeFileSync(join(target, 'skills', 'android-dev', 'references', 'extra.md'), 'extra\n', 'utf8');
  expectDrift(t, kit, target, 'references[/\\\\]extra\\.md.*多余文件', 'extra mirrored source');
  removeEntry(join(target, 'skills', 'android-dev', 'references', 'extra.md'));

  // 删除目标副本中某一 agent 的条目。
  const claudeEntry = snapshot(entry);
  removeEntry(entry);
  expectDrift(t, kit, target, '\\.claude[/\\\\]skills[/\\\\]android-dev.*缺失', 'missing managed entry');
  // 悬空符号链接：lstat 可见但 realpath 失败。
  try {
    symlinkSync(join(target, 'skills', 'not-there'), entry, process.platform === 'win32' ? 'junction' : 'dir');
  } catch { /* 无法创建链接的宿主不强行模拟；后续分支在其他地方覆盖 */ }
  if (lstatSync(entry).isSymbolicLink()) expectDrift(t, kit, target, 'android-dev.*(悬空|目标 skills)', 'dangling link');
  removeEntry(entry);
  syncFor(t, kit, target);
  assert.deepEqual(snapshot(entry), claudeEntry);

  // 把链接换成一个合法副本（模拟 cp fallback）应通过；修改/增加副本文件应失败。
  removeEntry(entry);
  cpSync(join(kit, 'skills', 'android-dev'), entry, { recursive: true });
  assert.equal(lstatSync(entry).isSymbolicLink(), false);
  assert.equal(checkFor(t, kit, target).status, 0);
  writeFileSync(join(entry, 'references', 'extra-agent-file.md'), 'tampered\n', 'utf8');
  expectDrift(t, kit, target, 'extra-agent-file\\.md.*多余文件', 'extra in copied agent skill');
  removeEntry(join(entry, 'references', 'extra-agent-file.md'));
  const entryFile = join(entry, 'SKILL.md');
  writeFileSync(entryFile, readFileSync(entryFile, 'utf8') + '\n// local change\n', 'utf8');
  expectDrift(t, kit, target, 'SKILL\\.md.*内容与内容源不一致', 'dirty copied agent skill');
  // 用指向别处的链接替换。
  removeEntry(entry);
  const decoy = join(target, '.agents', 'skills', 'android-dev');
  try {
    symlinkSync(realpathSync(decoy), entry, process.platform === 'win32' ? 'junction' : 'dir');
    expectDrift(t, kit, target, 'android-dev.*链接指向错误的目标', 'wrong symlink target');
  } catch { /* 同上 */ }
  syncFor(t, kit, target);
  if (lstatSync(decoy).isSymbolicLink()) {
    assert.equal(lstatSync(entry).isSymbolicLink(), true);
    assert.equal(realpathSync(entry), realpathSync(join(target, 'skills', 'android-dev')));
  } else {
    // 无创建链接权限的宿主要走合法拷贝回退。
    assert.equal(lstatSync(entry).isDirectory(), true);
  }

  // 普通文件代替技能目录。
  removeEntry(entry);
  writeFileSync(entry, 'not a directory\n', 'utf8');
  expectDrift(t, kit, target, 'android-dev.*既不是目录链接也不是目录副本', 'plain file in managed entry');
  syncFor(t, kit, target);
});
