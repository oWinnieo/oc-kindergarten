// 校验仓库 content/ 里的课程与 Skill，并检查校验规则本身。
import assert from 'node:assert/strict';
import path from 'node:path';

import { loadLearningContent, validateCourse, validateSkill } from './learning-content.mjs';

const { skills, courses, errors } = await loadLearningContent(path.join(process.cwd(), 'content'));
assert.deepEqual(errors, [], `content/ 有问题：\n${errors.join('\n')}`);
assert.ok(courses.length >= 1, '至少要有一门课');
assert.ok(courses.some((course) => course.slug === 'welcome'), '缺少第 0 课 welcome');
for (const skill of skills) {
  if (skill.origin === 'official' && skill.bundle) {
    assert.ok(skill.sourceUrl.startsWith('/api/skills/'), skill.slug);
    assert.ok(skill.bundle['SKILL.md'] || Object.keys(skill.bundle).length > 0, skill.slug);
  } else {
    assert.ok(skill.sourceUrl.startsWith('https://github.com/'), skill.slug);
  }
  assert.ok(skill.license);
}

const goodSkill = {
  name: '测试',
  summary: '测试用',
  origin: 'third_party',
  sourceUrl: 'https://github.com/a/b',
  license: 'MIT',
  author: 'a',
};
assert.deepEqual(validateSkill(goodSkill, 'ok-skill').errors, []);
assert.ok(validateSkill({ ...goodSkill, sourceUrl: 'https://evil.test/x' }, 'ok-skill').errors.length > 0);
assert.ok(validateSkill({ ...goodSkill, license: '' }, 'ok-skill').errors.length > 0);
assert.ok(validateSkill({ ...goodSkill, description: 'ghp_abcdefghijklmnopqrstuvwxyz' }, 'ok-skill').errors.length > 0);
assert.ok(validateSkill(goodSkill, 'Bad Slug').errors.length > 0);

const goodCourse = { title: '课', summary: '简介', kind: 'capability', skills: ['ok-skill'] };
const known = new Set(['ok-skill']);
assert.deepEqual(validateCourse(goodCourse, '主人', '宝宝', 'ok-course', known).errors, []);
assert.ok(validateCourse({ ...goodCourse, skills: [] }, '主人', '宝宝', 'ok-course', known).errors.length > 0);
assert.ok(validateCourse({ ...goodCourse, skills: ['missing'] }, '主人', '宝宝', 'ok-course', known).errors.length > 0);
assert.ok(validateCourse(goodCourse, '', '宝宝', 'ok-course', known).errors.length > 0);
assert.ok(validateCourse({ ...goodCourse, checkpoints: ['bogus'] }, '主人', '宝宝', 'ok-course', known).errors.length > 0);
const a = validateCourse(goodCourse, '主人', '宝宝', 'ok-course', known).course;
const b = validateCourse({ ...goodCourse, sortOrder: 9 }, '主人', '宝宝', 'ok-course', known).course;
const c = validateCourse(goodCourse, '主人改了', '宝宝', 'ok-course', known).course;
assert.equal(a.contentHash, b.contentHash, '排序变化不应产生新版本');
assert.notEqual(a.contentHash, c.contentHash, '正文变化要产生新版本');

process.stdout.write(`learning content verification passed (${courses.length} courses, ${skills.length} skills)\n`);
