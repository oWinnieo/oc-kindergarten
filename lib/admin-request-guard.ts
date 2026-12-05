import { NextResponse } from 'next/server';
import 'server-only';

import { authorizeAdminRequest } from './admin-session';
import { hasSameOrigin } from './owner-mutation-security';

/** 管理员接口守卫：未授权返回 401；写操作在未使用 Bearer 时要求同源。 */
export function guardAdminRequest(
  request: Request,
  options: { mutation: boolean },
): NextResponse | null {
  if (!authorizeAdminRequest(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (options.mutation) {
    const usesBearer = (request.headers.get('authorization') ?? '').startsWith('Bearer ');
    if (!usesBearer && !hasSameOrigin(request)) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
  }
  return null;
}

export async function readJsonBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: '请求体必须是 JSON' }, { status: 400 }),
    };
  }
}
