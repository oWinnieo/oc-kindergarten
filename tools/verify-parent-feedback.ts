import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  FEEDBACK_MAX_SCREENSHOTS,
  FEEDBACK_MESSAGE_MAX,
  feedbackUploadOwner,
  feedbackUploadPrefix,
  isOwnFeedbackUploadKey,
  parseAdminFeedbackPatch,
  parseCategoryInput,
  parseFeedbackContext,
  parseFeedbackSubmission,
  parseScreenshotLink,
  screenshotViewUrl,
  sniffImageType,
} from '../lib/parent-feedback-contract';

const parent = '98c04d6f-c161-4aa4-996e-0b07164b3bc6';
const other = '11111111-2222-4333-8444-555555555555';
const category = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ownKey = `feedback/${parent}/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.png`;
const otherKey = `feedback/${other}/2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.png`;

// 1. 截图 key 归属：只能引用自己前缀下的上传。
assert.equal(feedbackUploadPrefix(parent.toUpperCase()), `feedback/${parent}`);
assert.equal(isOwnFeedbackUploadKey(ownKey, parent), true);
assert.equal(isOwnFeedbackUploadKey(otherKey, parent), false);
assert.equal(isOwnFeedbackUploadKey(`${ownKey}/../x.png`, parent), false);
assert.equal(isOwnFeedbackUploadKey(ownKey.replace('.png', '.svg'), parent), false);
assert.equal(feedbackUploadOwner(ownKey), parent);
assert.equal(feedbackUploadOwner('feedback/../../etc/passwd'), null);
assert.equal(screenshotViewUrl(ownKey), `/api/feedback/screenshots/${ownKey}`);

// 2. 截图链接：只接受 https，拒绝带账号密码的地址。
assert.equal(parseScreenshotLink('https://example.com/a.png'), 'https://example.com/a.png');
assert.equal(parseScreenshotLink('http://example.com/a.png'), null);
assert.equal(parseScreenshotLink('javascript:alert(1)'), null);
assert.equal(parseScreenshotLink('https://user:pw@example.com/a.png'), null);
assert.equal(parseScreenshotLink(`https://example.com/${'a'.repeat(600)}`), null);

// 3. 提交校验。
const valid = parseFeedbackSubmission(
  {
    categoryId: category.toUpperCase(),
    message: '  宝宝显示成别人的了  ',
    agentId: 'agent-f3733731',
    screenshots: [
      { kind: 'upload', key: ownKey },
      { kind: 'upload', key: ownKey },
      { kind: 'link', url: 'https://example.com/a.png' },
    ],
    context: { path: '/family', viewMode: '3d', token: 'ockg_rt_secret', enrollmentStatus: 'active' },
  },
  parent,
);
assert.ok(valid.ok);
if (valid.ok) {
  assert.equal(valid.value.categoryId, category);
  assert.equal(valid.value.message, '宝宝显示成别人的了');
  assert.equal(valid.value.screenshots.length, 2, 'duplicate screenshots collapse');
  assert.deepEqual(Object.keys(valid.value.context).sort(), ['enrollmentStatus', 'path', 'viewMode']);
  assert.equal(JSON.stringify(valid.value.context).includes('ockg_rt_'), false);
}
assert.equal(parseFeedbackSubmission({ categoryId: 'x', message: '描述描述描述' }, parent).ok, false);
assert.equal(parseFeedbackSubmission({ categoryId: category, message: '短' }, parent).ok, false);
assert.equal(
  parseFeedbackSubmission({ categoryId: category, message: 'a'.repeat(FEEDBACK_MESSAGE_MAX + 1) }, parent).ok,
  false,
);
assert.equal(
  parseFeedbackSubmission({ categoryId: category, message: '描述描述描述', screenshots: [{ kind: 'upload', key: otherKey }] }, parent).ok,
  false,
  'cannot attach another parent upload',
);
assert.equal(
  parseFeedbackSubmission(
    {
      categoryId: category,
      message: '描述描述描述',
      screenshots: Array.from({ length: FEEDBACK_MAX_SCREENSHOTS + 1 }, (_, i) => ({ kind: 'link', url: `https://e.com/${i}.png` })),
    },
    parent,
  ).ok,
  false,
);
assert.equal(
  parseFeedbackSubmission({ categoryId: category, message: '描述描述描述', agentId: 'x; drop' }, parent).ok,
  false,
);
assert.deepEqual(parseFeedbackContext({ path: 'https://evil', viewMode: '4d', readiness: 'a\u0000b' }), { readiness: 'a b' });
assert.deepEqual(
  parseFeedbackContext({ courseSlug: 'word-pdf-images', skillSlug: 'Bad Slug!' }),
  { courseSlug: 'word-pdf-images' },
);

// 4. 老师处理：状态枚举、回复与内部备注。
assert.deepEqual(parseAdminFeedbackPatch({ status: 'resolved', teacherReply: ' 已修复 ', internalNote: '' }), {
  ok: true,
  value: { status: 'resolved', teacherReply: '已修复', internalNote: null },
});
assert.equal(parseAdminFeedbackPatch({ status: 'closed' }).ok, false);
assert.equal(parseAdminFeedbackPatch({}).ok, false);

// 5. 问题类型配置。
assert.deepEqual(parseCategoryInput({ label: '  AI   连不上 ' }, true), { ok: true, value: { label: 'AI 连不上' } });
assert.equal(parseCategoryInput({ label: '' }, true).ok, false);
assert.equal(parseCategoryInput({ label: 'x'.repeat(31) }, true).ok, false);
assert.equal(parseCategoryInput({ sortOrder: 1.5 }, false).ok, false);
assert.equal(parseCategoryInput({ enabled: 'yes' }, false).ok, false);
assert.equal(parseCategoryInput({}, false).ok, false);

// 6. 图片类型按文件头判断，不接受 SVG。
assert.equal(sniffImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.extension, 'png');
assert.equal(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.extension, 'jpg');
assert.equal(sniffImageType(Buffer.from('RIFF0000WEBPVP8 '))?.extension, 'webp');
assert.equal(sniffImageType(Buffer.from('GIF89a'))?.extension, 'gif');
assert.equal(sniffImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);

// 7. 接口守卫与隐私（源码层面）。
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const parentRoute = read('app/api/feedback/route.ts');
assert.ok(parentRoute.includes('authenticatedParentUserId') && parentRoute.includes('hasSameOrigin'));
const uploadRoute = read('app/api/feedback/screenshots/route.ts');
assert.ok(uploadRoute.includes('sniffImageType') && uploadRoute.includes('feedbackUploadPrefix(parentUserId)'));
assert.ok(uploadRoute.includes('hasSameOrigin'));
const viewRoute = read('app/api/feedback/screenshots/[...key]/route.ts');
assert.ok(viewRoute.includes('authorizeAdminRequest') && viewRoute.includes('feedbackUploadOwner'));
assert.ok(viewRoute.includes("'X-Content-Type-Options': 'nosniff'"));
for (const path of [
  'app/api/admin/feedback/route.ts',
  'app/api/admin/feedback/[feedbackId]/route.ts',
  'app/api/admin/feedback-categories/route.ts',
  'app/api/admin/feedback-categories/[categoryId]/route.ts',
]) {
  assert.ok(read(path).includes('guardAdminRequest'), `${path} must use admin guard`);
}
const service = read('lib/parent-feedback.ts');
const parentList = service.slice(service.indexOf('export async function listParentFeedback'), service.indexOf('export async function listAdminFeedback'));
assert.equal(parentList.includes('internalNote'), false, 'parents never receive internal notes');
assert.equal(parentList.includes('context'), false, 'parents never receive raw context');
assert.ok(service.includes('FEEDBACK_RATE_LIMIT.maxSubmissions'));
const r2 = read('lib/r2-storage.ts');
assert.ok(r2.includes("'server-only'") && !r2.includes('R2_PUBLIC_BASE_URL'), 'R2 bucket stays private');
const migration = read('drizzle/0011_parent_feedback.sql');
for (const label of ['宝宝显示或控制不对', '入园卡住', 'AI 连不上', '转学/毕业问题', '其他']) {
  assert.ok(migration.includes(label), `default category ${label}`);
}

console.log(
  'Parent feedback regression passed: upload key ownership, https links, submission/context whitelist, admin patch, category config, image sniffing, route guards, private R2',
);
