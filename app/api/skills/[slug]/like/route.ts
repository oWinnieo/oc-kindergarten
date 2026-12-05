import { setSkillLike } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 给好用的 Skill 点赞（每人每个 Skill 一次），再点一次取消。
export async function POST(request: Request, { params }: { params: { slug: string } }) {
  const owner = await requireOwner(request, 'skill:like');
  if (!owner.ok) return owner.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const liked = (body.value as Record<string, unknown> | null)?.liked;
  if (typeof liked !== 'boolean') return errorResponse('liked 必须是 true 或 false', 400);
  const outcome = await setSkillLike(params.slug, owner.parentUserId, liked);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return jsonResponse({ ok: true, ...outcome.value });
}
