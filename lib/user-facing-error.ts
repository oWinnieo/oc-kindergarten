/**
 * 把操作失败时拿到的错误转换成家长能看懂的提示。
 *
 * - 本身就是通俗中文的错误：原样显示。
 * - 英文、接口字段名、技术术语等不容易懂的错误：只给一句简单说明，
 *   并标记为 reportable，界面上提供「告诉老师」入口；原始信息脱敏后作为 detail 附带。
 */

export interface FriendlyError {
  /** 显示给家长的一句话。 */
  message: string;
  /** 是否建议家长「告诉老师」。 */
  reportable: boolean;
  /** 脱敏后的原始错误信息（仅 reportable 时提供），方便老师排查。 */
  detail: string | null;
}

const DETAIL_MAX = 300;

/** 去掉可能出现在错误信息里的凭证、长随机串和控制字符。 */
export function redactErrorDetail(text: string): string {
  return text
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/ockg_[a-z]{2,8}_[A-Za-z0-9_-]+/g, '[已隐藏]')
    .replace(/\b(?:Bearer|token|key|secret|password|cookie)\s*[:=]?\s*\S+/gi, '[已隐藏]')
    .replace(/[A-Za-z0-9+/_-]{32,}={0,2}/g, '[已隐藏]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, DETAIL_MAX);
}

const CJK_RE = /[㐀-鿿]/;
/** 接口字段名、驼峰/下划线标识符、常见技术术语。 */
const TECHNICAL_RE =
  /\b[a-z]+[A-Z][A-Za-z0-9]*|[A-Za-z]_[A-Za-z]|\b(?:API|JSON|SQL|HTTP|HTTPS|URL|UUID|SSE|stack|undefined|null|NaN|TypeError|SyntaxError|ReferenceError|ECONN\w*|ETIMEDOUT|fetch|cursor|arguments|payload|schema|enum|regex|v\d+)\b/;
/** 家长界面里常见、不算“技术词”的英文小写单词。 */
const ALLOWED_LOWERCASE = new Set(['ssh', 'bot', 'id', 'ok']);

export function isBeginnerFriendlyMessage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 160) return false;
  if (!CJK_RE.test(trimmed)) return false;
  if (TECHNICAL_RE.test(trimmed)) return false;
  const lowercaseWords = trimmed.match(/\b[a-z]{3,}\b/g) ?? [];
  return lowercaseWords.every((word) => ALLOWED_LOWERCASE.has(word));
}

function sentence(text: string): string {
  const trimmed = text.trim().replace(/[。.！!]+$/u, '');
  return `${trimmed}。`;
}

const KNOWN_MESSAGES: Array<{ match: RegExp; message: string; reportable: boolean }> = [
  { match: /^unauthori[sz]ed$|未登录|登录已过期/i, message: '登录已经过期了，请刷新页面重新登录后再试。', reportable: false },
  { match: /^forbidden$/i, message: '你没有权限做这个操作。如果你觉得不对，可以告诉老师。', reportable: true },
  { match: /^not found$/i, message: '没找到这条内容，可能已经被删除了，请刷新页面看看。', reportable: false },
  { match: /too many requests|rate limit/i, message: '操作有点太频繁了，请等一会儿再试。', reportable: false },
];

export function describeError(error: unknown, fallback: string): FriendlyError {
  const fallbackSentence = sentence(fallback || '操作没有成功');
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const name = error instanceof Error ? error.name : '';

  // fetch 本身失败（断网、DNS、跨域、请求被中断）。
  if (
    name === 'TypeError' &&
    /fetch|network|load failed|networkerror/i.test(raw)
  ) {
    return {
      message: `${fallbackSentence}网络好像不太稳定，请检查网络后再试一次。`,
      reportable: false,
      detail: null,
    };
  }
  if (name === 'AbortError') {
    return { message: `${fallbackSentence}请求被中断了，请再试一次。`, reportable: false, detail: null };
  }
  // 服务器返回的不是 JSON（例如网关错误页）。
  if (name === 'SyntaxError') {
    return {
      message: `${fallbackSentence}服务器暂时没有正常回应，请稍后再试。`,
      reportable: true,
      detail: redactErrorDetail(raw) || null,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { message: fallbackSentence, reportable: true, detail: null };
  }
  for (const known of KNOWN_MESSAGES) {
    if (known.match.test(trimmed)) {
      return {
        message: known.message,
        reportable: known.reportable,
        detail: known.reportable ? redactErrorDetail(trimmed) : null,
      };
    }
  }
  if (isBeginnerFriendlyMessage(trimmed)) {
    return { message: sentence(trimmed), reportable: false, detail: null };
  }
  return {
    message: `${fallbackSentence}遇到了一点小问题。`,
    reportable: true,
    detail: redactErrorDetail(trimmed) || null,
  };
}
