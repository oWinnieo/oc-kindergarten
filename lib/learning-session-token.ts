import { createHash, randomBytes } from 'node:crypto';

import { SESSION_TOKEN_PREFIX } from './learning-contract';

// 一次性上课地址里的口令：只能读这节课、回报这节课的亮灯，数据库只存哈希。
export function generateSessionToken(): string {
  return `${SESSION_TOKEN_PREFIX}${randomBytes(24).toString('base64url')}`;
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
