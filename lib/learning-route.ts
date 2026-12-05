import { NextResponse } from 'next/server';

import { consumesOwnerMutationAllowance, hasSameOrigin } from './owner-mutation-security';
import { authenticatedParentUserId } from './parent-session';

// 学习相关接口的公共处理：主人鉴权、同源校验、限流、上课地址的公开访问地址。

const NO_STORE = { 'Cache-Control': 'no-store' };

export function jsonResponse(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function errorResponse(error: string, status: number): NextResponse {
  return jsonResponse({ ok: false, error }, status);
}

export async function requireOwner(
  request: Request,
  action: string | null,
): Promise<{ ok: true; parentUserId: string } | { ok: false; response: NextResponse }> {
  if (action && request.headers.get('origin') && !hasSameOrigin(request)) {
    return { ok: false, response: errorResponse('跨站请求被拒绝', 403) };
  }
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) return { ok: false, response: errorResponse('请先登录', 401) };
  if (action) {
    const allowance = consumesOwnerMutationAllowance(parentUserId, action);
    if (!allowance.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          { ok: false, error: '操作太频繁了，请稍后再试' },
          { status: 429, headers: { ...NO_STORE, 'Retry-After': String(allowance.retryAfterSeconds) } },
        ),
      };
    }
  }
  return { ok: true, parentUserId };
}

export async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, response: errorResponse('请求体必须是 JSON', 400) };
  }
}

/** 反向代理后面也能拿到用户看到的站点地址（用于给宝宝的回报地址）。 */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(/:$/, '');
  if (host && /^(?:http|https)$/i.test(protocol) && /^[A-Za-z0-9.:-]+$/.test(host)) {
    return `${protocol.toLowerCase()}://${host}`;
  }
  return url.origin;
}

const TOKEN_WINDOW_MS = 60_000;
const TOKEN_MAX_PER_WINDOW = 30;
const globalForTokenLimit = globalThis as typeof globalThis & {
  __ocKindergartenLessonTokenWindows?: Map<string, { count: number; resetAt: number }>;
};
const tokenWindows = globalForTokenLimit.__ocKindergartenLessonTokenWindows ?? new Map();
globalForTokenLimit.__ocKindergartenLessonTokenWindows = tokenWindows;

/** 上课地址是公开可访问的，按地址限流，防止被刷。 */
export function consumeLessonTokenAllowance(key: string): boolean {
  const now = Date.now();
  const current = tokenWindows.get(key);
  if (!current || current.resetAt <= now) {
    if (tokenWindows.size > 5000) tokenWindows.clear();
    tokenWindows.set(key, { count: 1, resetAt: now + TOKEN_WINDOW_MS });
    return true;
  }
  if (current.count >= TOKEN_MAX_PER_WINDOW) return false;
  current.count += 1;
  return true;
}
