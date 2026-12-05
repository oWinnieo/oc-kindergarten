import assert from 'node:assert/strict';

import {
  agentSkillStatusForSession,
  applyCheckpointReport,
  buildAgentLessonDocument,
  buildLessonPrompt,
  checkpointKeysFor,
  checkpointLights,
  isSessionTokenShape,
  lessonStatusForSession,
  ownerLessonTransition,
  parseCheckpointReport,
  type SessionSnapshot,
} from '../lib/learning-contract';
import { generateSessionToken, hashSessionToken } from '../lib/learning-session-token';
import { searchTerms } from '../lib/learning';
import { isSafeHref, parseInline, parseMarkdown } from '../lib/simple-markdown';

// 1. 亮灯点：特色能力课默认 5 盏，第一盏永远是「读到课程」；卸载 2 盏。
assert.deepEqual(checkpointKeysFor('learn', 'capability'), [
  'read',
  'can_write_files',
  'skill_placed',
  'skill_recognized',
  'practice_done',
]);
assert.deepEqual(checkpointKeysFor('learn', 'foundation'), ['read', 'practice_done']);
assert.deepEqual(checkpointKeysFor('learn', 'foundation', ['practice_done', 'bogus', 'skill_removed']), [
  'read',
  'practice_done',
]);
assert.deepEqual(checkpointKeysFor('uninstall', 'capability', ['practice_done']), ['read', 'skill_removed']);

// 2. 回报解析：只接受认识的点，备注脱敏、限长。
assert.equal(parseCheckpointReport({ point: 'nope', ok: true }).ok, false);
assert.equal(parseCheckpointReport({ point: 'skill_placed', ok: 'yes' }).ok, false);
const parsed = parseCheckpointReport({ point: 'skill_placed', ok: true, note: 'token: ockg_rt_abcdefghijkl 放到 ~/.codex/skills/x' });
assert.equal(parsed.ok, true);
if (parsed.ok) {
  assert.ok(parsed.value.note && !parsed.value.note.includes('ockg_rt_'));
}
const longNote = parseCheckpointReport({ point: 'practice_done', ok: true, note: '好'.repeat(300) });
assert.ok(longNote.ok && longNote.value.note && longNote.value.note.length <= 120);

// 3. 亮灯流转：全部亮灯才算完成；能力不够算「不适合」；其他失败算「没装上」。
const now = new Date('2026-12-05T10:00:00Z');
const base: SessionSnapshot = {
  kind: 'learn',
  status: 'open',
  checkpointKeys: checkpointKeysFor('learn', 'capability'),
  checkpoints: {},
  expiresAt: new Date('2026-12-06T10:00:00Z'),
};
let state = base;
for (const point of base.checkpointKeys) {
  const outcome = applyCheckpointReport(state, { point, ok: true }, point === 'read' ? 'system' : 'agent', now);
  assert.equal(outcome.ok, true);
  if (!outcome.ok) break;
  state = { ...state, checkpoints: outcome.value.checkpoints, status: outcome.value.status };
  assert.equal(outcome.value.finished, point === 'practice_done');
}
assert.equal(state.status, 'completed');
assert.equal(lessonStatusForSession('learn', 'completed'), 'learned');
assert.equal(agentSkillStatusForSession('learn', 'completed', state.checkpoints), 'installed');
assert.equal(applyCheckpointReport(state, { point: 'practice_done', ok: true }, 'agent', now).ok, false);

const unsuitable = applyCheckpointReport(base, { point: 'can_write_files', ok: false, note: '我只能聊天' }, 'agent', now);
assert.ok(unsuitable.ok && unsuitable.value.status === 'unsuitable' && unsuitable.value.finished);
if (unsuitable.ok) {
  assert.equal(lessonStatusForSession('learn', unsuitable.value.status), 'unsuitable');
  assert.equal(agentSkillStatusForSession('learn', unsuitable.value.status, unsuitable.value.checkpoints), null);
}
const placed = applyCheckpointReport(base, { point: 'skill_placed', ok: true }, 'agent', now);
assert.ok(placed.ok);
if (placed.ok) {
  const failed = applyCheckpointReport(
    { ...base, checkpoints: placed.value.checkpoints },
    { point: 'skill_recognized', ok: false },
    'agent',
    now,
  );
  assert.ok(failed.ok && failed.value.status === 'failed');
  if (failed.ok) assert.equal(agentSkillStatusForSession('learn', 'failed', failed.value.checkpoints), 'install_failed');
}
assert.equal(applyCheckpointReport(base, { point: 'skill_removed', ok: true }, 'agent', now).ok, false);
assert.equal(applyCheckpointReport(base, { point: 'read', ok: false }, 'agent', now).ok, false);
assert.equal(
  applyCheckpointReport({ ...base, expiresAt: new Date('2026-12-05T09:00:00Z') }, { point: 'skill_placed', ok: true }, 'agent', now).ok,
  false,
);
assert.equal(agentSkillStatusForSession('uninstall', 'completed', {}), 'uninstalled');

const lights = checkpointLights(['read', 'skill_placed'], { read: { state: 'done', at: now.toISOString(), by: 'system' } });
assert.equal(lights[0].label, '① 读到课程');
assert.equal(lights[0].state, 'done');
assert.equal(lights[1].state, 'pending');

// 4. 主人操作：合格只能由主人在学习中 / 学会后标记；免修不等于合格；合格后才能打分。
assert.equal(ownerLessonTransition(null, 'pass').ok, false);
assert.deepEqual(ownerLessonTransition('learned', 'pass', 5), { ok: true, value: { status: 'passed', rating: 5 } });
assert.equal(ownerLessonTransition('learned', 'pass', 6).ok, false);
assert.deepEqual(ownerLessonTransition('failed', 'exempt'), { ok: true, value: { status: 'exempted', rating: null } });
assert.equal(ownerLessonTransition('passed', 'exempt').ok, false);
assert.equal(ownerLessonTransition('learned', 'rate', 3).ok, false);
assert.deepEqual(ownerLessonTransition('passed', 'rate', 3), { ok: true, value: { status: 'passed', rating: 3 } });

// 5. 一次性上课口令：格式固定、只存哈希；口令和课程文档里没有账号或运行凭证。
const token = generateSessionToken();
assert.equal(isSessionTokenShape(token), true);
assert.equal(isSessionTokenShape(`${token}x`), false);
assert.equal(isSessionTokenShape('../../etc'), false);
assert.equal(hashSessionToken(token).length, 64);
assert.notEqual(hashSessionToken(token), hashSessionToken(generateSessionToken()));
const prompt = buildLessonPrompt({
  origin: 'https://kindergarten-dev.rococo.dev/',
  token,
  kind: 'learn',
  courseTitle: '写文档去 AI 味',
  agentName: '小兔',
  ownerRole: 'assistant',
  skillName: '去 AI 味',
});
assert.ok(prompt.includes(`https://kindergarten-dev.rococo.dev/api/learn/session/${token}`));
assert.ok(prompt.includes('助教'));
assert.ok(!/ockg_rt_|Bearer|password/i.test(prompt));
const document = buildAgentLessonDocument({
  origin: 'https://kindergarten-dev.rococo.dev',
  token,
  kind: 'learn',
  ownerRole: 'observer',
  courseTitle: '写文档去 AI 味',
  agentView: '## 安装说明\n\n从来源安装。',
  checkpointKeys: checkpointKeysFor('learn', 'capability'),
  checkpoints: {},
  skills: [{ name: '去 AI 味', sourceUrl: 'https://github.com/a/b', license: 'CC BY-NC 4.0', licenseNote: '商用需授权' }],
});
assert.ok(document.includes(`/api/learn/session/${token}/checkpoint`));
assert.ok(document.includes('point: `can_write_files`'));
assert.ok(document.includes('CC BY-NC 4.0（商用需授权）'));
const uninstallDocument = buildAgentLessonDocument({
  origin: 'https://x.test',
  token,
  kind: 'uninstall',
  ownerRole: 'observer',
  courseTitle: '',
  agentView: '',
  checkpointKeys: checkpointKeysFor('uninstall', 'capability'),
  checkpoints: {},
  skills: [{ name: '去 AI 味', sourceUrl: 'https://github.com/a/b', license: 'MIT', licenseNote: null }],
});
assert.ok(uninstallDocument.startsWith('# 卸载：去 AI 味'));
const officialDocument = buildAgentLessonDocument({
  origin: 'https://x.test/',
  token,
  kind: 'learn',
  ownerRole: 'observer',
  courseTitle: '看懂报错',
  agentView: '下载 {{SITE_ORIGIN}}/api/skills/error-explainer/files/SKILL.md',
  checkpointKeys: checkpointKeysFor('learn', 'capability'),
  checkpoints: {},
  skills: [{ name: '报错翻译官', sourceUrl: '/api/skills/error-explainer/files/SKILL.md', license: 'MIT', licenseNote: null }],
});
assert.ok(officialDocument.includes('来源：https://x.test/api/skills/error-explainer/files/SKILL.md'));
assert.ok(officialDocument.includes('下载 https://x.test/api/skills/error-explainer/files/SKILL.md'));
assert.ok(uninstallDocument.includes('skill_removed'));

// 6. 关键字搜索：去掉通配符，最多 5 个词。
assert.deepEqual(searchTerms('  去 AI 味  '), ['去', 'AI', '味']);
assert.deepEqual(searchTerms('100%_\\x'), ['100', 'x']);
assert.deepEqual(searchTerms('a b c d e f g'), ['a', 'b', 'c', 'd', 'e']);
assert.deepEqual(searchTerms(null), []);

// 7. 极简 Markdown：只放行 https 和站内链接，不产生任何 HTML。
assert.equal(isSafeHref('https://github.com/x'), true);
assert.equal(isSafeHref('/skills/x'), true);
assert.equal(isSafeHref('//evil.test'), false);
assert.equal(isSafeHref('javascript:alert(1)'), false);
assert.deepEqual(parseInline('点 [这里](javascript:alert(1)) 看'), [
  { type: 'text', text: '点 ' },
  { type: 'text', text: '这里' },
  { type: 'text', text: ') 看' },
]);
const blocks = parseMarkdown(
  [
    '# 标题',
    '',
    '第一段 **加粗** 和 `code`。',
    '',
    '- 一',
    '- 二',
    '',
    '1. 甲',
    '2. 乙',
    '',
    '| 编号 | 意思 |',
    '|---|---|',
    '| 429 | 太频繁 |',
    '',
    '> 提示',
    '',
    '```bash',
    'echo <script>',
    '```',
  ].join('\n'),
);
assert.deepEqual(
  blocks.map((block) => block.type),
  ['heading', 'paragraph', 'list', 'list', 'table', 'quote', 'code'],
);
assert.equal(blocks[0].type === 'heading' && blocks[0].level, 2);
assert.equal(blocks[6].type === 'code' && blocks[6].text, 'echo <script>');

process.stdout.write('learning contract verification passed\n');
