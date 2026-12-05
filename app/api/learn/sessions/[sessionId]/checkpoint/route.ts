import { parseCheckpointReport } from '@/lib/learning-contract';
import { ownerReportCheckpoint } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';
import { isUuid } from '@/lib/parent-feedback-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 宝宝不能发网络请求时，主人根据宝宝的汇报替它点亮（或标记没做到）。
export async function POST(request: Request, { params }: { params: { sessionId: string } }) {
  const owner = await requireOwner(request, 'learn:checkpoint');
  if (!owner.ok) return owner.response;
  if (!isUuid(params.sessionId)) return errorResponse('找不到这节课', 404);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = parseCheckpointReport(body.value);
  if (!parsed.ok) return errorResponse(parsed.error, 400);
  const outcome = await ownerReportCheckpoint(owner.parentUserId, params.sessionId, parsed.value);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return jsonResponse({ ok: true, session: outcome.value });
}
