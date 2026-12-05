import assert from 'node:assert/strict';

import { parseFeedbackContext } from '../lib/parent-feedback-contract';
import {
  describeError,
  isBeginnerFriendlyMessage,
  redactErrorDetail,
} from '../lib/user-facing-error';

// 通俗中文错误：原样显示，不需要「告诉老师」。
{
  const friendly = describeError(new Error('配对码已过期，请重新生成'), '生成入园消息失败');
  assert.equal(friendly.message, '配对码已过期，请重新生成。');
  assert.equal(friendly.reportable, false);
  assert.equal(friendly.detail, null);
  assert.equal(isBeginnerFriendlyMessage('OpenClaw Agent ID 格式不正确'), true);
  assert.equal(isBeginnerFriendlyMessage('请用 ssh 登录那台电脑'), true);
}

// 字段名、英文、技术术语：简单说明 + 告诉老师，原始信息作为 detail。
for (const raw of ['enrollmentId 格式无效', 'cursor 格式无效', 'Unknown argument: foo', 'Agent Event API v1 收到无法解析的事件流数据', 'Internal Server Error']) {
  const result = describeError(new Error(raw), '保存失败');
  assert.equal(result.reportable, true, raw);
  assert.equal(result.message, '保存失败。遇到了一点小问题。', raw);
  assert.equal(result.detail, raw, raw);
}

// 常见英文状态：翻译成家长能懂的话。
assert.equal(describeError(new Error('Unauthorized'), '保存失败').message.includes('登录已经过期'), true);
assert.equal(describeError(new Error('Unauthorized'), '保存失败').reportable, false);
assert.equal(describeError(new Error('Forbidden'), '保存失败').reportable, true);
assert.equal(describeError(new Error('Not found'), '删除失败').message.includes('刷新页面'), true);

// 断网：fetch 抛 TypeError。
{
  const network = describeError(new TypeError('Failed to fetch'), '复制失败');
  assert.equal(network.message, '复制失败。网络好像不太稳定，请检查网络后再试一次。');
  assert.equal(network.reportable, false);
  const safari = describeError(new TypeError('Load failed'), '保存失败');
  assert.equal(safari.reportable, false);
}

// 服务器返回 HTML 错误页：response.json() 抛 SyntaxError。
{
  const html = describeError(new SyntaxError("Unexpected token '<', \"<html>\" is not valid JSON"), '确认入园失败');
  assert.equal(html.message, '确认入园失败。服务器暂时没有正常回应，请稍后再试。');
  assert.equal(html.reportable, true);
}

// 非 Error 值与空消息。
assert.equal(describeError(undefined, '操作失败').message, '操作失败。');
assert.equal(describeError(undefined, '操作失败').reportable, true);
assert.equal(describeError('名字太长了', '保存失败').message, '名字太长了。');

// 脱敏：凭证、长随机串不会出现在 detail 或反馈上下文里。
{
  const leaked = describeError(
    new Error('pair failed for ockg_rt_abcDEF123456 token=supersecretvalue ' + 'x'.repeat(40)),
    '配对失败',
  );
  assert.equal(leaked.reportable, true);
  assert.equal(leaked.detail?.includes('ockg_rt_'), false);
  assert.equal(leaked.detail?.includes('supersecretvalue'), false);
  assert.equal(leaked.detail?.includes('x'.repeat(40)), false);
  assert.equal(redactErrorDetail('a'.repeat(500)).length <= 300, true);
}

// 反馈上下文：允许附带操作名和脱敏后的错误信息。
{
  const context = parseFeedbackContext({
    path: '/family',
    action: '复制入园消息',
    errorDetail: 'boom ockg_rt_secretSECRET123',
    token: 'ockg_rt_shouldDrop',
  });
  assert.equal(context.action, '复制入园消息');
  assert.equal(context.errorDetail, 'boom [已隐藏]');
  assert.equal(JSON.stringify(context).includes('ockg_rt_'), false);
  assert.equal('token' in context, false);
}

console.log(
  'User-facing error regression passed: friendly passthrough, technical fallback + report, network/HTML/status mapping, redaction and feedback context',
);
