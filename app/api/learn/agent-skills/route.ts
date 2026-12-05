import { ownerMarkSkillUninstalled } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 主人已经自己删掉了 Skill 文件夹时，直接标记为已卸载。
export async function POST(request: Request) {
  const owner = await requireOwner(request, 'learn:agent-skill');
  if (!owner.ok) return owner.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = (body.value ?? {}) as Record<string, unknown>;
  if (typeof input.agentId !== 'string' || typeof input.skillSlug !== 'string' || input.status !== 'uninstalled') {
    return errorResponse('请选择宝宝和 Skill', 400);
  }
  const outcome = await ownerMarkSkillUninstalled(owner.parentUserId, input.agentId, input.skillSlug);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return jsonResponse({ ok: true, skill: outcome.value });
}
