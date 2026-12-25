import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_DESCRIPTION, MAX_LINES, validateKit } from '../scripts/validate.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(REPO, 'scripts', 'validate.mjs');

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'mobile-agent-kit-validate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    const file = join(root, ...rel.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content, 'utf8');
  }
  return root;
}

function skill(front, body = '\n# 测试\n') {
  return `---\n${front}\n---\n${body}`;
}

function singleSkill(t, text, extra = {}) {
  return fixture(t, { 'skills/demo/SKILL.md': text, ...extra });
}

function expectInvalid(t, text, pattern, extra) {
  const result = validateKit(singleSkill(t, text, extra));
  assert.equal(result.ok, false, `应拒绝: ${text.slice(0, 160)}`);
  assert.match(result.errors.join('\n'), pattern);
}

test('真实技能包通过；6 个描述合计与最长值符合预算，逐文件行数不超限', () => {
  const result = validateKit(REPO);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.equal(result.stats.skills, 6);
  assert.equal(result.stats.references, 21);
  assert.equal(result.stats.totalDescriptionChars, 665);
  assert.equal(result.stats.maxDescriptionChars, 138);
  assert.deepEqual(result.skills.map((item) => item.name), ['android-dev', 'harmony-dev', 'kmp-cmp', 'mobile-review', 'mobile-verify', 'mobile-workflow']);
  for (const { name, description } of result.skills) {
    assert.ok([...description].length <= MAX_DESCRIPTION, name);
    assert.ok(!description.includes('\n'), name);
    const lines = readFileSync(join(REPO, 'skills', name, 'SKILL.md'), 'utf8').replace(/\r\n?/g, '\n').split('\n');
    if (lines.at(-1) === '') lines.pop();
    assert.ok(lines.length <= MAX_LINES, `${name}: ${lines.length}`);
  }
  const cli = spawnSync(process.execPath, [CLI], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /\[validate\] 通过: 6 个技能, 21 篇 references/);
  assert.match(cli.stdout, /description 共 665 字符，最长 138/);
  assert.equal(cli.stderr, '');
});

test('frontmatter 缺失或未闭合明确失败；CLI 非零并给出文件与实际行号', (t) => {
  for (const [text, pattern] of [
    ['# 没有 frontmatter\n', /SKILL\.md:1: 缺少 frontmatter/],
    ['---\nname: demo\ndescription: ok\n', /SKILL\.md:1: frontmatter 未闭合/],
  ]) {
    expectInvalid(t, text, pattern);
  }
  // 闭合后的 --- 属于 Markdown 正文分隔线，不是 frontmatter。
  assert.deepEqual(validateKit(singleSkill(t, skill('name: demo\ndescription: ok', '\n---\n正文\n'))).errors, []);
  const root = singleSkill(t, '---\nname: demo\ndescription: ok\n');
  const cli = spawnSync(process.execPath, [CLI, root], { encoding: 'utf8' });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /skills\/demo\/SKILL\.md:1: frontmatter 未闭合/);
  assert.match(cli.stderr, /\[validate\] 失败: 1 个问题/);
  assert.equal(cli.stdout, '');
});

test('必填字段、空白与字符串类型', (t) => {
  expectInvalid(t, skill('description: 有描述'), /缺少必填字段 name/);
  expectInvalid(t, skill('name: demo'), /缺少必填字段 description/);
  for (const bad of ['', '   ', '""', "''", "'  '", '"  "']) {
    expectInvalid(t, skill(`name: demo\ndescription: ${bad}`), /description/);
  }
  for (const bad of ['null', '~', 'true', 'false', '123', '1.5', '-2', '.inf', '+.INF', '.nan', '-.NaN']) {
    expectInvalid(t, skill(`name: demo\ndescription: ${bad}`), /非字符串|字符串|起始指示符/);
  }
  for (const key of ['license', 'compatibility']) {
    expectInvalid(t, skill(`name: demo\ndescription: ok\n${key}`), /无法解析 frontmatter 行/);
    expectInvalid(t, skill(`name: demo\ndescription: ok\n${key}: value: extra`), /未加引号|起始指示符/);
    for (const bad of ['', '   ', '""', "''"]) {
      expectInvalid(t, skill(`name: demo\ndescription: ok\n${key}: ${bad}`), new RegExp(`${key}|需要非空`));
    }
  }
});

test('name 语法、长度和目录一致性', (t) => {
  for (const name of ['Demo', 'demo_x', 'demo--kit', '-demo', 'demo-', '演示', 'demo kit']) {
    expectInvalid(t, skill(`name: ${name}\ndescription: ok`), /name 只允许/);
  }
  const longName = 'a'.repeat(65);
  expectInvalid(t, skill(`name: ${longName}\ndescription: ok`), /name 超过 64/);
  expectInvalid(t, skill('name: other\ndescription: ok'), /必须与目录名 "demo" 一致/);
  const result = validateKit(singleSkill(t, skill(`name: demo\ndescription: ok\nlicense: MIT\ncompatibility: "Node 18+"\nmetadata:\n  family: mobile\n  stage: orchestration`)));
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
});

test('字段白名单：拒绝重复与宿主专有字段', (t) => {
  for (const key of ['context', 'allowed-tools', 'model', 'hooks', 'when_to_use', 'argument-hint']) {
    expectInvalid(t, skill(`name: demo\ndescription: ok\n${key}: x`), new RegExp(`不支持的字段 ${key}`));
  }
  expectInvalid(t, skill('name: demo\nname: demo\ndescription: ok'), /字段重复: name/);
  expectInvalid(t, skill('name: demo\ndescription: ok\ndescription: again'), /字段重复: description/);
  expectInvalid(t, skill('name: demo\ndescription: ok\nlicense: MIT\nlicense: Apache-2.0'), /字段重复: license/);
  expectInvalid(t, skill('name: demo\ndescription: ok\nmetadata:\n  a: x\na: y'), /不支持的字段 a/);
});

test('引号标量：合法转义与冒号通过，未闭合、坏转义和尾随垃圾失败', (t) => {
  const ok = validateKit(singleSkill(t, skill([
    'name: demo',
    'description: "触发: Android；转义 \\"引号\\"、\\\\ 反斜杠、\\u4e2d 文；# 不是注释"',
    "license: 'MIT''s'",
    'compatibility: ">=18" # 尾随注释',
    'metadata:',
    '  owner: "a: b"',
    "  note: 'it''s fine' # 注释",
  ].join('\n'))));
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.ok, true);
  // 纯量中冒号后无空格、非首字符的 # 是合法文本。
  const plain = validateKit(singleSkill(t, skill('name: demo\ndescription: 触发:Android a#tag')));
  assert.deepEqual(plain.errors, []);

  for (const [bad, pattern] of [
    ['"未闭合', /双引号未闭合/],
    ['"abc\\q"', /JSON 兼容转义/],
    ['"abc"\t', /控制字符|制表符/],
    ["'未闭合", /单引号未闭合/],
    ["'abc''", /单引号未闭合/],
    ['"ok" trailing', /只能有空白或注释/],
    ["'ok' trailing", /只能有空白或注释/],
    ['"ok"#没有空格', /只能有空白或注释/],
    ['"line1\\nline2"', /解码后的控制字符或换行/],
    ['"tab\\there"', /解码后的控制字符或换行/],
    ['"nul\\u0000here"', /解码后的控制字符或换行/],
  ]) {
    expectInvalid(test, skill(`name: demo\ndescription: ${bad}`), pattern);
  }
});

test('普通纯量拒绝 YAML 指示符、映射、块值、多行与内联集合', (t) => {
  for (const bad of ['@bad', '`bad', '*alias', '&anchor', '!tag', '|', '>', '{a: b}', '[a, b]', '#comment', '- bad', '? bad', ': bad', 'a: b', 'abc:', 'a #b', '!!str x', '%tag']) {
    expectInvalid(t, skill(`name: demo\ndescription: ${bad}\n  indented: x`), /description|意外的缩进/);
  }
  expectInvalid(t, skill('name: demo\ndescription: first\n  second'), /意外的缩进/);
  expectInvalid(t, skill('name: demo\ndescription:\n  second'), /description|意外的缩进/);
  expectInvalid(t, skill('name: demo\ndescription: |\n  second'), /超出预算|不支持|需要非空|意外的缩进/);
  expectInvalid(t, skill('name: demo\ndescription: >-\n  second'), /超出预算|不支持|需要非空|起始指示符|意外的缩进|无法解析/);
  expectInvalid(t, skill('name: demo\ndescription: "ok"\n  second'), /意外的缩进/);
  expectInvalid(t, skill('name: demo\ndescription: ok\n\tlicense: MIT'), /制表符/);
});

test('metadata 只允许扁平缩进标量映射', (t) => {
  for (const [bad, pattern] of [
    ['metadata: {family: mobile}', /metadata 必须写成/],
    ['metadata: [mobile]', /metadata 必须写成/],
    ['metadata: mobile', /metadata 必须写成/],
    ['metadata:\n  - mobile', /metadata 仅支持/],
    ['metadata:\n  family:\n    nested: x', /metadata\.family|不支持嵌套/],
    ['metadata:\n  family: [a, b]', /起始指示符|metadata\.family/],
    ['metadata:\n  family: ok\n    nested: x', /metadata 仅支持/],
    ['metadata:\n  family: a\n  family: b', /metadata 键重复/],
    ['metadata:\n  "family": a', /metadata 仅支持/],
    ['metadata:\n  family: |', /起始指示符|metadata\.family/],
    ['metadata:\n\tfamily: x', /制表符/],
  ]) {
    expectInvalid(t, skill(`name: demo\ndescription: ok\n${bad}`), pattern);
  }
  expectInvalid(t, skill('name: demo\ndescription: ok\nmetadata:'), /metadata 至少需要/);
  expectInvalid(t, skill('name: demo\ndescription: ok\nmetadata:\n  family: ""'), /metadata\.family/);
  assert.deepEqual(validateKit(singleSkill(t, skill('name: demo\ndescription: ok\nmetadata:\n  family: ok\nlicense: MIT'))).errors, []);
});

test('description 按 Unicode code point 计数：ASCII 与 emoji 边界', (t) => {
  for (const make of [(n) => 'a'.repeat(n), (n) => '😀'.repeat(n)]) {
    const passText = make(160);
    assert.equal(passText.length >= 160, true);
    const pass = validateKit(singleSkill(t, skill(`name: demo\ndescription: ${passText}`)));
    assert.deepEqual(pass.errors, []);
    const root = singleSkill(t, skill(`name: demo\ndescription: ${make(161)}`));
    const fail = validateKit(root);
    assert.equal(fail.ok, false);
    assert.match(fail.errors[0], /161 个 Unicode 字符/);
  }
});

test('SKILL.md 200/201 行边界；单个尾换行不额外计行；支持 BOM、CRLF 与 LF', (t) => {
  const front = '---\nname: demo\ndescription: 合法描述\nlicense: MIT\nmetadata:\n  owner: kit\n---\n';
  // 7 行 frontmatter + 193 行正文 = 200 行。
  const body = Array(MAX_LINES - 7).fill('正文').join('\n');
  const passRoot = singleSkill(t, front + body);
  const pass = validateKit(passRoot);
  assert.deepEqual(pass.errors, []);
  assert.equal(readFileSync(join(passRoot, 'skills', 'demo', 'SKILL.md'), 'utf8').trimEnd().split('\n').length, 200);
  expectInvalid(t, front + body + '\n再一行', /SKILL\.md:201:.*共 201 行，超过 200 行/);
  const crlfBom = singleSkill(t, '\uFEFF' + (front + body).replace(/\n/g, '\r\n'));
  assert.deepEqual(validateKit(crlfBom).errors, []);
  const withoutFinalNewline = validateKit(singleSkill(t, front + body.trimEnd()));
  assert.deepEqual(withoutFinalNewline.errors, []);
});

test('技能目录缺失、为空或只有非技能文件时失败', (t) => {
  const missing = fixture(t, { 'README.md': 'x' });
  assert.match(validateKit(missing).errors[0], /无法读取技能源目录/);
  const empty = fixture(t, { 'skills/.keep': '' });
  assert.match(validateKit(empty).errors[0], /未找到 skills\/<name>\/SKILL\.md/);
  const stray = fixture(t, { 'skills/not-a-skill/references/a.md': 'x' });
  const strayResult = validateKit(stray);
  assert.equal(strayResult.ok, false);
  assert.ok(strayResult.errors.some((error) => /skills\/not-a-skill\/SKILL\.md:1: 技能目录缺少 SKILL\.md/.test(error)));
  // 混入有效技能时，缺少入口文档的目录也不能被静默忽略。
  const mixed = fixture(t, { 'skills/good/SKILL.md': skill('name: good\ndescription: ok'), 'skills/broken/references/a.md': 'x' });
  const mixedResult = validateKit(mixed);
  assert.equal(mixedResult.ok, false);
  assert.equal(mixedResult.skills.length, 1);
  assert.ok(mixedResult.errors.some((error) => /skills\/broken\/SKILL\.md:1: 技能目录缺少 SKILL\.md/.test(error)));
});

test('源文档必须是有效 UTF-8：拒绝非法字节，不把替换字符当作内容通过', (t) => {
  const valid = skill('name: demo\ndescription: ok', '\n见 `references/bad.md`。\n');
  for (const [rel, bytes] of [
    ['skills/demo/SKILL.md', [0x2d, 0x2d, 0x2d, 0x0a, 0xff, 0xfe]],
    ['skills/demo/SKILL.md', [0xc3, 0x28]],
    ['skills/demo/references/bad.md', [0x41, 0xe2, 0x82]],
  ]) {
    const files = { 'skills/demo/SKILL.md': valid, 'skills/demo/references/bad.md': '# ref\n' };
    if (rel === 'skills/demo/SKILL.md') delete files['skills/demo/references/bad.md'];
    const root = fixture(t, files);
    writeFileSync(join(root, ...rel.split('/')), Buffer.from(bytes));
    const result = validateKit(root);
    assert.equal(result.ok, false, rel);
    assert.ok(result.errors.some((error) => error.includes(`${rel}:1:`) && error.includes('需要有效的 UTF-8 文本')), result.errors.join('\n'));
  }
});

test('引用校验：references、scripts、同目录 references 与本地 Markdown 链接', (t) => {
  const body = '\n# 文档\n\n见 `references/guide.md`、`./scripts/tool.sh`。\n\n[指南](references/guide.md#part) 与 [外链](https://example.com/a) 及 [锚点](#文档)。\n\n模板 `plans/<feature>.md`、目标 `libs.versions.toml`、`@kit.NetworkKit` 不算本技能引用。\n';
  const extra = {
    'skills/demo/references/guide.md': '# Guide\n\n回到 `../SKILL.md` 或同目录 `more.md`；外链 [guide](https://example.com)。\n\n目标工程示例：`build.gradle.kts`、`gradle/libs.versions.toml`、`mapping.txt`、`libs.versions.toml`、`src/main/AndroidManifest.xml`、`@kit.AbilityKit`。\n\n模板 `<name>`、`references/`、`plans/<feature>.md`、`AGENTS.md` 忽略。\n',
    'skills/demo/references/more.md': '[上级](../SKILL.md)\n',
    'skills/demo/scripts/tool.sh': '#!/bin/sh\nexit 0\n',
  };
  assert.deepEqual(validateKit(fixture(t, { 'skills/demo/SKILL.md': skill('name: demo\ndescription: ok', body), ...extra })).errors, []);

  expectInvalid(t, skill('name: demo\ndescription: ok', '\n见 `references/missing.md`。\n'), /SKILL\.md:6: 引用的文件不存在.*references\/missing\.md/);
  expectInvalid(t, skill('name: demo\ndescription: ok', '\n见 `references/` 与 `missing.sh`、`scripts/missing.sh`。\n'), /引用的文件不存在.*scripts\/missing\.sh/);
  expectInvalid(t, skill('name: demo\ndescription: ok', '\n`references/../../outside.md`\n'), /越出技能目录/);
  const outside = fixture(t, { 'outside.md': 'x', 'skills/demo/SKILL.md': skill('name: demo\ndescription: ok', '\n`references/missing.md`\n') });
  writeFileSync(join(outside, 'skills', 'demo', 'references'), 'not a dir', 'utf8');
  assert.equal(validateKit(outside).ok, false);

  expectInvalid(t, skill('name: demo\ndescription: ok', '\n[本地链接](references/missing.md)\n'), /本地链接目标不存在/);
  expectInvalid(t, skill('name: demo\ndescription: ok', '\n![图](../outside.png)\n'), /本地链接越出技能目录/);
  expectInvalid(t, skill('name: demo\ndescription: ok', '\n[相对](../../outside.md)\n'), /本地链接越出技能目录/);
  const refs = {
    'skills/demo/SKILL.md': skill('name: demo\ndescription: ok', '\n见 `references/a.md`。\n'),
    'skills/demo/references/a.md': '# A\n\n见 `guide.md` 与 `nested/b.md`。\n\n[本目录](nested/b.md)\n',
    'skills/demo/references/guide.md': '# G\n',
    'skills/demo/references/nested/b.md': '# B\n',
  };
  assert.deepEqual(validateKit(fixture(t, refs)).errors, []);
  refs['skills/demo/references/a.md'] = '# A\n\n见 `guide.md` 与 `absent.md`。\n';
  const badBare = validateKit(fixture(t, refs));
  assert.equal(badBare.ok, false);
  assert.ok(badBare.errors.some((line) => /references\/a\.md:3:.*absent\.md/.test(line)), badBare.errors.join('\n'));
});

test('HarmonyOS 代码围栏自洽门：拒绝 V1，允许 V2、正文反例、注释和字符串', (t) => {
  const harmony = (body, extra = {}) => validateKit(fixture(t, {
    'skills/harmony-dev/SKILL.md': skill('name: harmony-dev\ndescription: ok', body),
    ...extra,
  }));
  const good = `
# V2 示例

正文反例：新代码不要用 \`@State\`、@Prop 或 @Observed 等 V1 装饰符。

\`\`\`arkts
@Entry
@ComponentV2
struct Page {
  @Local count: number = 0;
  @Param title: string = '';
  @Event onSave: () => void = () => {};
  @Computed get doubled(): number { return this.count * 2; }
  @Monitor('count') onCount() {}
  build() { Button('ok').id('ok') }
}
@ObservedV2 class Model { @Trace value: number = 0; }
@Builder function row() {}
@Reusable
struct Row {}
// @State 在注释里只是说明。
const disabled = '@State @Prop @Link in a string';
/* @StorageLink 也不在生效代码中 */
\`\`\`

~~~bash
echo '@State' # 文档中的反例，不是 ArkTS 代码
~~~
`;
  const pass = harmony(good);
  assert.deepEqual(pass.errors, []);
  for (const decorator of ['@Component', '@State', '@Prop', '@Link', '@Provide', '@Consume', '@Observed', '@ObjectLink', '@Watch', '@StorageLink', '@StorageProp']) {
    const result = harmony(`\n# 反例\n\n\`\`\`arkts\n${decorator} item\n\`\`\`\n`);
    assert.equal(result.ok, false, decorator);
    assert.ok(result.errors.some((error) => error.endsWith(`V1 装饰符 ${decorator}；请改用 V2（本仓库约定，不是所有 API 版本的平台限制）`)), result.errors.join('\n'));
    assert.ok(result.errors[0].includes('SKILL.md:9:'), result.errors[0]);
  }
  // 同一名称的 V2 装饰符不能被 V1 正则误伤。
  assert.equal(harmony('\n```arkts\n@ComponentV2\nstruct X { @Local a: number = 0; }\n@ObservedV2 class Y { @Trace b: number = 0; }\n```\n').ok, true);
  // 非 ArkTS 语法的普通代码围栏也按本仓库约定扫描；只有 harmony-dev 目录启用此门。
  const other = validateKit(fixture(t, { 'skills/demo/SKILL.md': skill('name: demo\ndescription: ok', '\n```arkts\n@Component\nstruct X { @State n: number = 0; }\n```\n') }));
  assert.deepEqual(other.errors, []);
});

test('HarmonyOS 门禁递归 references；围栏同字符、至少等长才关闭，逐块屏蔽，未闭合给实际行', (t) => {
  const harmony = (body, extra = {}) => validateKit(fixture(t, {
    'skills/harmony-dev/SKILL.md': skill('name: harmony-dev\ndescription: ok', '\n[S](references/gotchas.md)\n'),
    'skills/harmony-dev/references/gotchas.md': body,
    ...extra,
  }));
  const badRef = harmony('# 坑\n\n~~~arkts\n@State n: number = 0\n~~~\n');
  assert.equal(badRef.ok, false);
  assert.match(badRef.errors[0], /references\/gotchas\.md:4:.*V1 装饰符 @State/);

  const longer = harmony('# 文档\n\n`````arkts\n@ComponentV2\nstruct X {}\n```\n~~~~\n`````\n\n正文 @State 不算代码。\n');
  assert.deepEqual(longer.errors, []);

  const tooShort = harmony('# 文档\n\n~~~arkts\n@ComponentV2\nstruct X {}\n~~\n@State n: number = 0\n~~~\n');
  assert.equal(tooShort.ok, false);
  assert.ok(tooShort.errors.some((error) => /gotchas\.md:7:.*@State/.test(error)), tooShort.errors.join('\n'));

  const unclosed = harmony('# 文档\n\n```arkts\n@ComponentV2\nstruct X {}\n');
  assert.equal(unclosed.ok, false);
  assert.ok(unclosed.errors.some((error) => /gotchas\.md:3: Markdown 代码围栏未闭合/.test(error)), unclosed.errors.join('\n'));

  // 前一块的未闭合块注释不能把后一块的真实 V1 装饰符屏蔽掉。
  const independent = harmony('# 文档\n\n```arkts\n/* unfinished comment\n```\n\n```arkts\n@State n: number = 0\n```\n');
  assert.equal(independent.ok, false);
  assert.ok(independent.errors.some((error) => /gotchas\.md:8:.*@State/.test(error)), independent.errors.join('\n'));
});
