import { getOwnerLearningOverview } from '@/lib/learning';
import { jsonResponse, requireOwner } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 我的宝宝团：每只宝宝学过的课和装上的 Skill。
export async function GET(request: Request) {
  const owner = await requireOwner(request, null);
  if (!owner.ok) return owner.response;
  return jsonResponse({ ok: true, ...(await getOwnerLearningOverview(owner.parentUserId)) });
}
