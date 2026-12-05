import { isSessionTokenShape, parseCheckpointReport } from '@/lib/learning-contract';
import { findSessionIdByToken, reportSessionCheckpoint } from '@/lib/learning';
import { consumeLessonTokenAllowance, errorResponse, jsonResponse, readJson } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 宝宝回报亮灯。只凭一次性上课地址，只能改这一节课。
export async function POST(request: Request, { params }: { params: { token: string } }) {
  const token = params.token;
  if (!isSessionTokenShape(token)) return errorResponse('上课地址无效', 404);
  if (!consumeLessonTokenAllowance(`report:${token}`)) return errorResponse('请求太频繁，请稍后再试', 429);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = parseCheckpointReport(body.value);
  if (!parsed.ok) return errorResponse(parsed.error, 400);
  const sessionId = await findSessionIdByToken(token);
  if (!sessionId) return errorResponse('上课地址无效，请主人在网页上重新发上课口令', 404);
  const outcome = await reportSessionCheckpoint(sessionId, parsed.value, 'agent');
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  const done = Object.values(outcome.value.checkpoints).filter((item) => item.state === 'done').length;
  return jsonResponse({
    ok: true,
    status: outcome.value.status,
    lit: done,
    message:
      outcome.value.status === 'completed'
        ? '全部亮灯！请回到主人那里汇报你学会了什么。'
        : outcome.value.status === 'open'
          ? '收到，这盏灯亮了，继续下一步。'
          : '已记录这一步没做到，请告诉主人，主人可以咨询老师是否重修。',
  });
}
