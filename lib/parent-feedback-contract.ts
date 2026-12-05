import { redactErrorDetail } from './user-facing-error';

// 「告诉老师」反馈：纯校验逻辑（不依赖数据库，便于 verify 覆盖）。

export const FEEDBACK_STATUSES = ['open', 'in_progress', 'resolved'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  open: '已收到',
  in_progress: '处理中',
  resolved: '已解决',
};

export const FEEDBACK_MESSAGE_MIN = 5;
export const FEEDBACK_MESSAGE_MAX = 1000;
export const FEEDBACK_REPLY_MAX = 2000;
export const FEEDBACK_MAX_SCREENSHOTS = 3;
export const FEEDBACK_SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
export const FEEDBACK_LINK_MAX = 500;
export const FEEDBACK_RATE_LIMIT = { windowMinutes: 10, maxSubmissions: 5 } as const;
export const FEEDBACK_CATEGORY_LABEL_MAX = 30;
export const FEEDBACK_CATEGORY_MAX_COUNT = 30;

export type FeedbackScreenshot =
  | { kind: 'upload'; key: string }
  | { kind: 'link'; url: string };

export interface FeedbackContext {
  path?: string;
  userAgent?: string;
  viewMode?: '2d' | '3d';
  enrollmentStatus?: string;
  readiness?: string;
  /** 从操作失败提示打开时：家长当时在做的操作。 */
  action?: string;
  /** 从操作失败提示打开时：脱敏后的原始错误信息。 */
  errorDetail?: string;
  /** 从课程或 Skill 打开时：相关课程、Skill 的 slug。 */
  courseSlug?: string;
  skillSlug?: string;
}

export interface FeedbackSubmission {
  categoryId: string;
  message: string;
  agentId: string | null;
  context: FeedbackContext;
  screenshots: FeedbackScreenshot[];
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGENT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ENROLLMENT_STATUS_RE = /^[a-z_]{1,40}$/;
const CONTENT_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  // 去掉控制字符，避免日志/展示被污染。
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return cleaned ? cleaned.slice(0, max) : undefined;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** 上传截图的对象 key 必须落在该家长自己的前缀下，防止引用别人的截图。 */
export function feedbackUploadPrefix(parentUserId: string): string {
  return `feedback/${parentUserId.toLowerCase()}`;
}

export function isOwnFeedbackUploadKey(key: string, parentUserId: string): boolean {
  const prefix = `${feedbackUploadPrefix(parentUserId)}/`;
  return (
    key.startsWith(prefix) &&
    /^feedback\/[0-9a-f-]{36}\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/.test(key)
  );
}

/** 从截图 key 中取出所属家长 id（用于查看权限判断）。 */
export function feedbackUploadOwner(key: string): string | null {
  const match = /^feedback\/([0-9a-f-]{36})\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/.exec(key);
  return match ? match[1] : null;
}

export function parseScreenshotLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > FEEDBACK_LINK_MAX) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function parseFeedbackContext(value: unknown): FeedbackContext {
  const record = asRecord(value) ?? {};
  const context: FeedbackContext = {};
  const path = clip(record.path, 200);
  if (path && path.startsWith('/')) context.path = path;
  const userAgent = clip(record.userAgent, 300);
  if (userAgent) context.userAgent = userAgent;
  if (record.viewMode === '2d' || record.viewMode === '3d') {
    context.viewMode = record.viewMode;
  }
  if (typeof record.enrollmentStatus === 'string' && ENROLLMENT_STATUS_RE.test(record.enrollmentStatus)) {
    context.enrollmentStatus = record.enrollmentStatus;
  }
  const readiness = clip(record.readiness, 120);
  if (readiness) context.readiness = readiness;
  const action = clip(record.action, 60);
  if (action) context.action = action;
  const errorDetail = clip(record.errorDetail, 300);
  if (errorDetail) context.errorDetail = redactErrorDetail(errorDetail);
  if (typeof record.courseSlug === 'string' && CONTENT_SLUG_RE.test(record.courseSlug)) {
    context.courseSlug = record.courseSlug;
  }
  if (typeof record.skillSlug === 'string' && CONTENT_SLUG_RE.test(record.skillSlug)) {
    context.skillSlug = record.skillSlug;
  }
  return context;
}

export function parseFeedbackSubmission(
  input: unknown,
  parentUserId: string,
): Result<FeedbackSubmission> {
  const record = asRecord(input);
  if (!record) return { ok: false, error: '请求格式不正确' };
  if (!isUuid(record.categoryId)) return { ok: false, error: '请选择问题类型' };
  const message = typeof record.message === 'string' ? record.message.trim() : '';
  if (message.length < FEEDBACK_MESSAGE_MIN) {
    return { ok: false, error: `请再多写几个字描述问题（至少 ${FEEDBACK_MESSAGE_MIN} 个字）` };
  }
  if (message.length > FEEDBACK_MESSAGE_MAX) {
    return { ok: false, error: `描述最多 ${FEEDBACK_MESSAGE_MAX} 个字` };
  }
  let agentId: string | null = null;
  if (record.agentId !== undefined && record.agentId !== null && record.agentId !== '') {
    if (typeof record.agentId !== 'string' || !AGENT_ID_RE.test(record.agentId)) {
      return { ok: false, error: '相关宝宝无效' };
    }
    agentId = record.agentId;
  }
  const rawShots = record.screenshots === undefined ? [] : record.screenshots;
  if (!Array.isArray(rawShots)) return { ok: false, error: '截图格式不正确' };
  if (rawShots.length > FEEDBACK_MAX_SCREENSHOTS) {
    return { ok: false, error: `最多附 ${FEEDBACK_MAX_SCREENSHOTS} 张截图` };
  }
  const screenshots: FeedbackScreenshot[] = [];
  const seen = new Set<string>();
  for (const raw of rawShots) {
    const shot = asRecord(raw);
    if (shot?.kind === 'upload' && typeof shot.key === 'string') {
      if (!isOwnFeedbackUploadKey(shot.key, parentUserId)) {
        return { ok: false, error: '截图无效，请重新上传' };
      }
      if (!seen.has(shot.key)) {
        seen.add(shot.key);
        screenshots.push({ kind: 'upload', key: shot.key });
      }
    } else if (shot?.kind === 'link') {
      const url = parseScreenshotLink(shot.url);
      if (!url) return { ok: false, error: '截图链接必须是 https:// 开头的完整地址' };
      if (!seen.has(url)) {
        seen.add(url);
        screenshots.push({ kind: 'link', url });
      }
    } else {
      return { ok: false, error: '截图格式不正确' };
    }
  }
  return {
    ok: true,
    value: {
      categoryId: record.categoryId.toLowerCase(),
      message,
      agentId,
      context: parseFeedbackContext(record.context),
      screenshots,
    },
  };
}

export interface AdminFeedbackPatch {
  status?: FeedbackStatus;
  teacherReply?: string | null;
  internalNote?: string | null;
}

function optionalLongText(value: unknown, label: string): Result<string | null | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, error: `${label}格式不正确` };
  const trimmed = value.trim();
  if (trimmed.length > FEEDBACK_REPLY_MAX) {
    return { ok: false, error: `${label}最多 ${FEEDBACK_REPLY_MAX} 个字` };
  }
  return { ok: true, value: trimmed || null };
}

export function parseAdminFeedbackPatch(input: unknown): Result<AdminFeedbackPatch> {
  const record = asRecord(input);
  if (!record) return { ok: false, error: '请求格式不正确' };
  const patch: AdminFeedbackPatch = {};
  if (record.status !== undefined) {
    if (!(FEEDBACK_STATUSES as readonly unknown[]).includes(record.status)) {
      return { ok: false, error: '状态无效' };
    }
    patch.status = record.status as FeedbackStatus;
  }
  const reply = optionalLongText(record.teacherReply, '回复');
  if (!reply.ok) return reply;
  if (reply.value !== undefined) patch.teacherReply = reply.value;
  const note = optionalLongText(record.internalNote, '内部备注');
  if (!note.ok) return note;
  if (note.value !== undefined) patch.internalNote = note.value;
  if (Object.keys(patch).length === 0) return { ok: false, error: '没有要保存的改动' };
  return { ok: true, value: patch };
}

export interface CategoryInput {
  label?: string;
  sortOrder?: number;
  enabled?: boolean;
}

export function parseCategoryInput(input: unknown, requireLabel: boolean): Result<CategoryInput> {
  const record = asRecord(input);
  if (!record) return { ok: false, error: '请求格式不正确' };
  const value: CategoryInput = {};
  if (record.label !== undefined || requireLabel) {
    const label = typeof record.label === 'string' ? record.label.replace(/\s+/g, ' ').trim() : '';
    if (!label) return { ok: false, error: '类型名称不能为空' };
    if (label.length > FEEDBACK_CATEGORY_LABEL_MAX) {
      return { ok: false, error: `类型名称最多 ${FEEDBACK_CATEGORY_LABEL_MAX} 个字` };
    }
    value.label = label;
  }
  if (record.sortOrder !== undefined) {
    if (!Number.isInteger(record.sortOrder) || (record.sortOrder as number) < 0 || (record.sortOrder as number) > 9999) {
      return { ok: false, error: '排序必须是 0–9999 的整数' };
    }
    value.sortOrder = record.sortOrder as number;
  }
  if (record.enabled !== undefined) {
    if (typeof record.enabled !== 'boolean') return { ok: false, error: '启用状态无效' };
    value.enabled = record.enabled;
  }
  if (!requireLabel && Object.keys(value).length === 0) {
    return { ok: false, error: '没有要保存的改动' };
  }
  return { ok: true, value };
}

/** 按文件头判断图片类型，不信任浏览器给的 MIME；不接受 SVG。 */
export function sniffImageType(
  bytes: Uint8Array,
): { contentType: string; extension: string } | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { contentType: 'image/png', extension: 'png' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { contentType: 'image/gif', extension: 'gif' };
  }
  return null;
}

export function screenshotViewUrl(key: string): string {
  return `/api/feedback/screenshots/${key.split('/').map(encodeURIComponent).join('/')}`;
}
