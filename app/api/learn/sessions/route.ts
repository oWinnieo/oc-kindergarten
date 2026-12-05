import { isOwnerRole } from '@/lib/learning-contract';
import { startLessonSession } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 主人给宝宝安排上课：返回一次性上课地址的口令，主人复制给宝宝。
export async function POST(request: Request) {
  const owner = await requireOwner(request, 'learn:start');
  if (!owner.ok) return owner.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = (body.value ?? {}) as Record<string, unknown>;
  if (typeof input.courseSlug !== 'string' || typeof input.agentId !== 'string') {
    return errorResponse('请选择课程和宝宝', 400);
  }
  if (!isOwnerRole(input.ownerRole)) return errorResponse('请选择你这次的角色', 400);
  const started = await startLessonSession({
    parentUserId: owner.parentUserId,
    agentId: input.agentId,
    courseSlug: input.courseSlug,
    ownerRole: input.ownerRole,
  });
  if (!started.ok) return errorResponse(started.error, started.status);
  return jsonResponse({ ok: true, session: started.value });
}
