import type { OwnerLessonAction } from '@/lib/learning-contract';
import { applyOwnerLessonAction } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ACTIONS: OwnerLessonAction[] = ['pass', 'exempt', 'rate'];

// 主人在课程卡片上标记合格、免修或打分。
export async function POST(request: Request) {
  const owner = await requireOwner(request, 'learn:progress');
  if (!owner.ok) return owner.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = (body.value ?? {}) as Record<string, unknown>;
  if (typeof input.courseSlug !== 'string' || typeof input.agentId !== 'string') {
    return errorResponse('请选择课程和宝宝', 400);
  }
  if (!ACTIONS.includes(input.action as OwnerLessonAction)) return errorResponse('不支持的操作', 400);
  const rating = input.rating === undefined || input.rating === null ? input.rating : Number(input.rating);
  const outcome = await applyOwnerLessonAction({
    parentUserId: owner.parentUserId,
    agentId: input.agentId,
    courseSlug: input.courseSlug,
    action: input.action as OwnerLessonAction,
    rating: rating as number | null | undefined,
  });
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return jsonResponse({ ok: true, progress: outcome.value });
}
