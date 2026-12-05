import { getCourseStateForOwner } from '@/lib/learning';
import { errorResponse, jsonResponse, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 课程页：主人每只宝宝在这门课上的状态和亮灯。
export async function GET(request: Request, { params }: { params: { slug: string } }) {
  const owner = await requireOwner(request, null);
  if (!owner.ok) return owner.response;
  const agents = await getCourseStateForOwner(owner.parentUserId, params.slug);
  if (!agents) return errorResponse('找不到这门课', 404);
  return jsonResponse({ ok: true, agents });
}
