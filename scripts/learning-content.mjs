// 读取并校验仓库 content/ 里的课程与 Skill（导入脚本和回归脚本共用）。
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const COURSE_KINDS = ['foundation', 'capability'];
export const CONTENT_STATUSES = ['draft', 'published', 'archived'];
export const AREAS = ['beginner', 'advanced', 'expert'];
export const SKILL_ORIGINS = ['official', 'third_party', 'community'];
export const KNOWN_CHECKPOINTS = [
  'read',
  'can_write_files',
  'skill_placed',
  'skill_recognized',
  'practice_done',
];
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const SECRET_RE = /ockg_[a-z]{2,8}_[A-Za-z0-9_-]{8,}|\bsk-[A-Za-z0-9]{16,}|\bghp_[A-Za-z0-9]{20,}|\bAKIA[A-Z0-9]{16}\b/;

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim());
}

function requireText(errors, where, value, field, max = 200) {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(`${where}: ${field} 必填`);
    return '';
  }
  if (value.length > max) errors.push(`${where}: ${field} 超过 ${max} 字`);
  return value.trim();
}

export function contentHash(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export const SKILL_BUNDLE_MAX_FILES = 20;
export const SKILL_BUNDLE_MAX_BYTES = 200 * 1024;
const BUNDLE_PATH_RE = /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:md|txt|json|ya?ml|py|sh|js|mjs|ts)$/;

export function officialSkillFileUrl(slug, file = 'SKILL.md') {
  return `/api/skills/${slug}/files/${file}`;
}

export function validateSkill(raw, fileSlug, bundle = null) {
  const errors = [];
  const where = `skills/${fileSlug}.json`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [`${where}: 必须是 JSON 对象`] };
  }
  if (!SLUG_RE.test(fileSlug)) errors.push(`${where}: 文件名必须是小写字母、数字和连字符`);
  const skill = {
    slug: fileSlug,
    name: requireText(errors, where, raw.name, 'name', 60),
    summary: requireText(errors, where, raw.summary, 'summary', 120),
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    tags: isStringArray(raw.tags) ? raw.tags.map((tag) => tag.trim()) : [],
    suitableAgents: isStringArray(raw.suitableAgents) ? raw.suitableAgents.map((v) => v.trim()) : [],
    origin: raw.origin,
    sourceUrl:
      raw.origin === 'official' && bundle
        ? officialSkillFileUrl(fileSlug)
        : requireText(errors, where, raw.sourceUrl, 'sourceUrl', 300),
    sourceCommit: typeof raw.sourceCommit === 'string' && raw.sourceCommit.trim() ? raw.sourceCommit.trim() : null,
    license: requireText(errors, where, raw.license, 'license', 60),
    licenseNote: typeof raw.licenseNote === 'string' && raw.licenseNote.trim() ? raw.licenseNote.trim() : null,
    author: requireText(errors, where, raw.author, 'author', 80),
    authorUrl: typeof raw.authorUrl === 'string' && raw.authorUrl.trim() ? raw.authorUrl.trim() : null,
    sortOrder: Number.isInteger(raw.sortOrder) ? raw.sortOrder : 0,
    status: raw.status ?? 'published',
  };
  if (!SKILL_ORIGINS.includes(skill.origin)) errors.push(`${where}: origin 只能是 ${SKILL_ORIGINS.join(' / ')}`);
  if (!CONTENT_STATUSES.includes(skill.status)) errors.push(`${where}: status 只能是 ${CONTENT_STATUSES.join(' / ')}`);
  if (skill.origin === 'official' && bundle) {
    const files = Object.keys(bundle);
    if (!files.includes('SKILL.md')) errors.push(`${where}: 自制 Skill 的文件夹里必须有 SKILL.md`);
    if (files.length > SKILL_BUNDLE_MAX_FILES) errors.push(`${where}: 文件太多（最多 ${SKILL_BUNDLE_MAX_FILES} 个）`);
    const bytes = files.reduce((sum, file) => sum + Buffer.byteLength(bundle[file]), 0);
    if (bytes > SKILL_BUNDLE_MAX_BYTES) errors.push(`${where}: 文件总大小超过 200KB`);
    for (const file of files) {
      if (!BUNDLE_PATH_RE.test(file) || file.includes('..')) errors.push(`${where}: 不支持的文件名 ${file}`);
    }
    if (bundle['SKILL.md'] && !/^---\n[\s\S]*?\bname:\s*\S[\s\S]*?\bdescription:\s*\S[\s\S]*?\n---/.test(bundle['SKILL.md'])) {
      errors.push(`${where}: SKILL.md 开头必须有含 name、description 的 YAML 头`);
    }
    if (SECRET_RE.test(JSON.stringify(bundle))) errors.push(`${where}: Skill 文件里疑似有密钥`);
    skill.bundle = bundle;
  } else if (skill.origin === 'official' && !raw.sourceUrl) {
    errors.push(`${where}: 自制 Skill 需要 content/skill-files/${fileSlug}/ 文件夹或 sourceUrl`);
  } else if (skill.sourceUrl && !skill.sourceUrl.startsWith('https://github.com/')) {
    errors.push(`${where}: sourceUrl 必须是 https://github.com/ 开头`);
  }
  if (skill.authorUrl && !/^https:\/\//.test(skill.authorUrl)) errors.push(`${where}: authorUrl 必须是 https 地址`);
  if (skill.sourceCommit && !/^[0-9a-f]{7,40}$/.test(skill.sourceCommit)) {
    errors.push(`${where}: sourceCommit 必须是提交号`);
  }
  if (SECRET_RE.test(JSON.stringify(raw))) errors.push(`${where}: 内容里疑似有密钥`);
  skill.contentHash = contentHash(skill);
  return { skill, errors };
}

export function validateCourse(raw, ownerView, agentView, dirSlug, knownSkillSlugs) {
  const errors = [];
  const where = `courses/${dirSlug}`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [`${where}/course.json: 必须是 JSON 对象`] };
  }
  if (!SLUG_RE.test(dirSlug)) errors.push(`${where}: 目录名必须是小写字母、数字和连字符`);
  const course = {
    slug: dirSlug,
    title: requireText(errors, where, raw.title, 'title', 60),
    summary: requireText(errors, where, raw.summary, 'summary', 160),
    tags: isStringArray(raw.tags) ? raw.tags.map((tag) => tag.trim()) : [],
    kind: raw.kind,
    area: raw.area ?? 'beginner',
    status: raw.status ?? 'published',
    sortOrder: Number.isInteger(raw.sortOrder) ? raw.sortOrder : 0,
    estimatedMinutes: Number.isInteger(raw.estimatedMinutes) ? raw.estimatedMinutes : null,
    suitableAgents: isStringArray(raw.suitableAgents) ? raw.suitableAgents.map((v) => v.trim()) : [],
    checkpoints: isStringArray(raw.checkpoints) ? raw.checkpoints : [],
    skills: isStringArray(raw.skills) ? raw.skills : [],
    changeNote: typeof raw.changeNote === 'string' ? raw.changeNote.trim() : null,
    ownerView: typeof ownerView === 'string' ? ownerView.trim() : '',
    agentView: typeof agentView === 'string' ? agentView.trim() : '',
  };
  if (!COURSE_KINDS.includes(course.kind)) errors.push(`${where}: kind 只能是 ${COURSE_KINDS.join(' / ')}`);
  if (!AREAS.includes(course.area)) errors.push(`${where}: area 只能是 ${AREAS.join(' / ')}`);
  if (!CONTENT_STATUSES.includes(course.status)) errors.push(`${where}: status 只能是 ${CONTENT_STATUSES.join(' / ')}`);
  if (!course.ownerView) errors.push(`${where}: owner.md 不能为空`);
  if (!course.agentView) errors.push(`${where}: agent.md 不能为空`);
  for (const key of course.checkpoints) {
    if (!KNOWN_CHECKPOINTS.includes(key)) errors.push(`${where}: 不认识的亮灯点 ${key}`);
  }
  for (const slug of course.skills) {
    if (!knownSkillSlugs.has(slug)) errors.push(`${where}: 引用了不存在的 Skill ${slug}`);
  }
  if (course.kind === 'capability' && course.skills.length === 0) {
    errors.push(`${where}: 特色能力课至少要关联一个 Skill`);
  }
  if (SECRET_RE.test(`${course.ownerView}\n${course.agentView}`)) errors.push(`${where}: 内容里疑似有密钥`);
  const { skills: _skills, status: _status, sortOrder: _sortOrder, ...versioned } = course;
  course.contentHash = contentHash(versioned);
  return { course, errors };
}

async function readBundle(dir) {
  const files = {};
  async function walk(current, prefix) {
    const entries = await readdir(current, { withFileTypes: true }).catch(() => null);
    if (!entries) return false;
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(current, entry.name), relative);
      else if (entry.isFile()) files[relative] = await readFile(path.join(current, entry.name), 'utf8');
    }
    return true;
  }
  return (await walk(dir, '')) ? files : null;
}

async function readOptional(file) {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
}

export async function loadLearningContent(rootDir) {
  const errors = [];
  const skills = [];
  const courses = [];
  const skillDir = path.join(rootDir, 'skills');
  const courseDir = path.join(rootDir, 'courses');
  const skillFiles = (await readdir(skillDir).catch(() => [])).filter((name) => name.endsWith('.json')).sort();
  for (const file of skillFiles) {
    const slug = file.replace(/\.json$/, '');
    let raw;
    try {
      raw = JSON.parse(await readFile(path.join(skillDir, file), 'utf8'));
    } catch (error) {
      errors.push(`skills/${file}: JSON 解析失败（${error.message}）`);
      continue;
    }
    const bundle = await readBundle(path.join(rootDir, 'skill-files', slug));
    const result = validateSkill(raw, slug, bundle);
    errors.push(...result.errors);
    if (result.skill) skills.push(result.skill);
  }
  const knownSkillSlugs = new Set(skills.map((skill) => skill.slug));
  const courseDirs = (await readdir(courseDir, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const slug of courseDirs) {
    const base = path.join(courseDir, slug);
    const json = await readOptional(path.join(base, 'course.json'));
    if (json === null) {
      errors.push(`courses/${slug}: 缺少 course.json`);
      continue;
    }
    let raw;
    try {
      raw = JSON.parse(json);
    } catch (error) {
      errors.push(`courses/${slug}/course.json: JSON 解析失败（${error.message}）`);
      continue;
    }
    const result = validateCourse(
      raw,
      await readOptional(path.join(base, 'owner.md')),
      await readOptional(path.join(base, 'agent.md')),
      slug,
      knownSkillSlugs,
    );
    errors.push(...result.errors);
    if (result.course) courses.push(result.course);
  }
  return { skills, courses, errors };
}
