import { startUninstallSession } from '@/lib/learning';
import { errorResponse, jsonResponse, readJson, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 主人让宝宝卸载某个 Skill：和上课一样发一次性地址，宝宝删除后回报亮灯。
export async function POST(request: Request) {
  const owner = await requireOwner(request, 'learn:uninstall');
  if (!owner.ok) return owner.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = (body.value ?? {}) as Record<string, unknown>;
  if (typeof input.skillSlug !== 'string' || typeof input.agentId !== 'string') {
    return errorResponse('请选择宝宝和 Skill', 400);
  }
  const started = await startUninstallSession({
    parentUserId: owner.parentUserId,
    agentId: input.agentId,
    skillSlug: input.skillSlug,
  });
  if (!started.ok) return errorResponse(started.error, started.status);
  return jsonResponse({ ok: true, session: started.value });
}
