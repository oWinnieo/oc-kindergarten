import { getOwnerSession } from '@/lib/learning';
import { errorResponse, jsonResponse, requireOwner } from '@/lib/learning-route';
import { isUuid } from '@/lib/parent-feedback-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 主人查看一次上课的亮灯进度（网页轮询）。
export async function GET(request: Request, { params }: { params: { sessionId: string } }) {
  const owner = await requireOwner(request, null);
  if (!owner.ok) return owner.response;
  if (!isUuid(params.sessionId)) return errorResponse('找不到这节课', 404);
  const session = await getOwnerSession(owner.parentUserId, params.sessionId);
  if (!session) return errorResponse('找不到这节课', 404);
  return jsonResponse({ ok: true, session });
}
