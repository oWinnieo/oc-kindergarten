import { createHash, createHmac, randomUUID } from 'node:crypto';
import 'server-only';

// Cloudflare R2（S3 兼容）私有存储：只用 Node 内置 crypto 做 SigV4 签名，不引入 AWS SDK。
// 参考 winnie-world 的 r2Storage.js；区别是这里的 bucket 保持私有，图片只经本站鉴权接口读取。

const R2_HOST_RE = /^[a-z0-9]+(?:\.(?:eu|us|fedramp))?\.r2\.cloudflarestorage\.com$/i;

export interface R2Config {
  configured: boolean;
  host: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
}

export function getR2Config(env: NodeJS.ProcessEnv = process.env): R2Config {
  const rawEndpoint = (env.R2_ENDPOINT ?? '').trim().replace(/\/+$/, '');
  const accountId = (env.R2_ACCOUNT_ID ?? '').trim();
  const accessKeyId = (env.R2_ACCESS_KEY_ID ?? '').trim();
  const secretAccessKey = (env.R2_SECRET_ACCESS_KEY ?? '').trim();
  const bucketName = (env.R2_BUCKET ?? '').trim();

  let host = '';
  if (rawEndpoint) {
    try {
      const parsed = new URL(rawEndpoint);
      if (
        parsed.protocol === 'https:' &&
        (parsed.pathname === '/' || parsed.pathname === '') &&
        R2_HOST_RE.test(parsed.hostname)
      ) {
        host = parsed.hostname;
      }
    } catch {
      host = '';
    }
  } else if (accountId && /^[a-z0-9]+$/i.test(accountId)) {
    host = `${accountId}.r2.cloudflarestorage.com`;
  }

  return {
    configured: Boolean(host && accessKeyId && secretAccessKey && bucketName),
    host,
    accessKeyId,
    secretAccessKey,
    bucketName,
  };
}

export function isR2Configured(): boolean {
  return getR2Config().configured;
}

export class R2Error extends Error {
  constructor(
    message: string,
    readonly code: 'R2_NOT_CONFIGURED' | 'R2_REQUEST_FAILED' | 'R2_NOT_FOUND',
  ) {
    super(message);
  }
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function signedRequest(input: {
  method: 'GET' | 'PUT';
  objectKey: string;
  body?: Buffer;
  extraHeaders?: Record<string, string>;
}): { url: string; headers: Record<string, string> } {
  const cfg = getR2Config();
  if (!cfg.configured) {
    throw new R2Error('截图存储（Cloudflare R2）尚未配置', 'R2_NOT_CONFIGURED');
  }
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${input.objectKey
    .split('/')
    .map(encodeRfc3986)
    .join('/')}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const payloadHash = sha256Hex(input.body ?? '');

  const headers: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(input.extraHeaders ?? {}).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ]),
    ),
    host: cfg.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const headerNames = Object.keys(headers).sort();
  const canonicalHeaders = headerNames
    .map((name) => `${name}:${headers[name].trim()}\n`)
    .join('');
  const signedHeaders = headerNames.join(';');
  const canonicalRequest = [
    input.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const { host: _host, ...sendHeaders } = headers;
  void _host;
  return {
    url: `https://${cfg.host}${canonicalUri}`,
    headers: {
      ...sendHeaders,
      authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

/** 上传一张已校验过类型与大小的图片，返回对象 key（不返回公开链接：bucket 是私有的）。 */
export async function putPrivateObject(input: {
  prefix: string;
  extension: string;
  contentType: string;
  body: Buffer;
}): Promise<string> {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const objectKey = `${input.prefix}/${yyyy}/${mm}/${randomUUID()}.${input.extension}`;
  const request = signedRequest({
    method: 'PUT',
    objectKey,
    body: input.body,
    extraHeaders: {
      'cache-control': 'private, max-age=31536000, immutable',
      'content-type': input.contentType,
    },
  });
  const response = await fetch(request.url, {
    method: 'PUT',
    headers: request.headers,
    body: input.body,
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new R2Error(`截图上传失败（${response.status}）`, 'R2_REQUEST_FAILED');
  }
  return objectKey;
}

/** 读取私有对象，交给鉴权后的接口转发给浏览器。 */
export async function getPrivateObject(
  objectKey: string,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const request = signedRequest({ method: 'GET', objectKey });
  const response = await fetch(request.url, {
    method: 'GET',
    headers: request.headers,
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 404) {
    throw new R2Error('截图不存在', 'R2_NOT_FOUND');
  }
  if (!response.ok) {
    throw new R2Error(`截图读取失败（${response.status}）`, 'R2_REQUEST_FAILED');
  }
  return {
    body: await response.arrayBuffer(),
    contentType: response.headers.get('content-type') ?? 'application/octet-stream',
  };
}
