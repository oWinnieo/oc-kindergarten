'use client';

import { useEffect, useRef, useState } from 'react';

import CasdoorSignInButton from '@/components/CasdoorSignInButton';
import {
  FEEDBACK_MAX_SCREENSHOTS,
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  parseScreenshotLink,
  screenshotViewUrl,
} from '@/lib/parent-feedback-contract';
import type { FeedbackContext, FeedbackScreenshot } from '@/lib/parent-feedback-contract';

interface FeedbackMeta {
  categories: Array<{ id: string; label: string }>;
  agents: Array<{ agentId: string; name: string }>;
  uploadEnabled: boolean;
}

interface FeedbackButtonProps {
  /** 按钮文字，默认「告诉老师」。 */
  label?: string;
  className?: string;
  /** 预选的相关宝宝。 */
  agentId?: string;
  /** 调用方额外提供的排查信息（显示模式、入园状态、进度灯等）。 */
  context?: Omit<FeedbackContext, 'path' | 'userAgent'>;
  /** 提交成功后回调（例如刷新「我的反馈」）。 */
  onSubmitted?: () => void;
  /** 预选的问题类型（按名称匹配，找不到就用第一个）。 */
  categoryLabel?: string;
  /** 预填的问题描述。 */
  initialMessage?: string;
}

export default function FeedbackButton({
  label = '告诉老师',
  className = 'feedbackTrigger',
  agentId,
  context,
  onSubmitted,
  categoryLabel,
  initialMessage,
}: FeedbackButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <FeedbackDialog
          initialAgentId={agentId}
          initialMessage={initialMessage}
          preferredCategoryLabel={categoryLabel}
          context={context}
          onClose={() => setOpen(false)}
          onSubmitted={onSubmitted}
        />
      ) : null}
    </>
  );
}

export function FeedbackDialog({
  initialAgentId,
  initialMessage,
  preferredCategoryLabel,
  context,
  onClose,
  onSubmitted,
}: {
  initialAgentId?: string;
  /** 预填的问题描述（例如从操作失败提示里打开时）。 */
  initialMessage?: string;
  /** 预选的问题类型名称。 */
  preferredCategoryLabel?: string;
  context?: Omit<FeedbackContext, 'path' | 'userAgent'>;
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const [meta, setMeta] = useState<FeedbackMeta | null>(null);
  const [loginRequired, setLoginRequired] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [agentId, setAgentId] = useState(initialAgentId ?? '');
  const [message, setMessage] = useState(initialMessage ?? '');
  const [screenshots, setScreenshots] = useState<FeedbackScreenshot[]>([]);
  const [linkDraft, setLinkDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState('/');
  const [userAgent, setUserAgent] = useState('');

  useEffect(() => {
    setPath(window.location.pathname);
    setUserAgent(navigator.userAgent);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch('/api/feedback', { cache: 'no-store' });
        const body = await response.json();
        if (cancelled) return;
        if (response.status === 401) {
          setLoginRequired(true);
          return;
        }
        if (!response.ok || !body.ok) throw new Error(body.error ?? '加载失败');
        setMeta({
          categories: body.categories,
          agents: body.agents,
          uploadEnabled: Boolean(body.uploadEnabled),
        });
        setCategoryId(
          (current) =>
            current ||
            body.categories.find((category: { label: string }) => category.label === preferredCategoryLabel)?.id ||
            body.categories[0]?.id ||
            '',
        );
        setAgentId((current) =>
          current && body.agents.some((agent: { agentId: string }) => agent.agentId === current)
            ? current
            : '',
        );
      } catch (caught) {
        if (!cancelled) setLoadError(caught instanceof Error ? caught.message : '加载失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preferredCategoryLabel]);

  const roomLeft = FEEDBACK_MAX_SCREENSHOTS - screenshots.length;

  const handleUpload = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/feedback/screenshots', { method: 'POST', body: form });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) throw new Error(body.error ?? '上传失败');
      setScreenshots((current) => [...current, { kind: 'upload', key: body.key }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '上传失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddLink = () => {
    const url = parseScreenshotLink(linkDraft);
    if (!url) {
      setError('截图链接必须是 https:// 开头的完整地址');
      return;
    }
    setError(null);
    setScreenshots((current) => [...current, { kind: 'link', url }]);
    setLinkDraft('');
  };

  const handleSubmit = async () => {
    setError(null);
    if (message.trim().length < FEEDBACK_MESSAGE_MIN) {
      setError(`请再多写几个字描述问题（至少 ${FEEDBACK_MESSAGE_MIN} 个字）`);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId,
          agentId: agentId || null,
          message,
          screenshots,
          context: { ...context, path, userAgent },
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) throw new Error(body.error ?? '提交失败');
      setDone(true);
      onSubmitted?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '提交失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="feedbackBackdrop" role="presentation" onClick={onClose}>
      <div
        className="feedbackDialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="feedbackDialogHeader">
          <h2 id="feedback-dialog-title">告诉老师</h2>
          <button type="button" className="feedbackClose" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        {loginRequired ? (
          <div className="feedbackBody">
            <p>登录后才能给老师发反馈，老师处理后你也能看到回复。</p>
            <CasdoorSignInButton callbackUrl={path} variant="inline" />
          </div>
        ) : loadError ? (
          <p className="feedbackError">{loadError}</p>
        ) : !meta ? (
          <p className="feedbackBody">正在加载…</p>
        ) : done ? (
          <div className="feedbackBody">
            <p className="feedbackSuccess">✅ 已经告诉老师了。</p>
            <p>
              可以在 <a href="/family#my-feedback">家庭页「我的反馈」</a> 看处理进度和老师的回复。
            </p>
            <button type="button" className="parentPrimaryAction" onClick={onClose}>
              好的
            </button>
          </div>
        ) : (
          <div className="feedbackBody">
            <fieldset className="feedbackCategories">
              <legend>遇到了什么问题？</legend>
              {meta.categories.map((category) => (
                <label key={category.id} className={categoryId === category.id ? 'isSelected' : ''}>
                  <input
                    type="radio"
                    name="feedback-category"
                    value={category.id}
                    checked={categoryId === category.id}
                    onChange={() => setCategoryId(category.id)}
                  />
                  {category.label}
                </label>
              ))}
            </fieldset>

            {meta.agents.length > 0 ? (
              <label className="feedbackField">
                <span>和哪只宝宝有关？（选填）</span>
                <select value={agentId} onChange={(event) => setAgentId(event.target.value)}>
                  <option value="">不确定 / 不相关</option>
                  {meta.agents.map((agent) => (
                    <option key={agent.agentId} value={agent.agentId}>
                      {agent.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="feedbackField">
              <span>说说发生了什么</span>
              <textarea
                value={message}
                maxLength={FEEDBACK_MESSAGE_MAX}
                rows={4}
                placeholder="例如：frontend 入园后在教室里点它，提示是别人的宝宝，刷新后还是一样。"
                onChange={(event) => setMessage(event.target.value)}
              />
              <small>
                {message.trim().length}/{FEEDBACK_MESSAGE_MAX}
              </small>
            </label>

            <div className="feedbackField">
              <span>截图（选填，最多 {FEEDBACK_MAX_SCREENSHOTS} 张）</span>
              {screenshots.length > 0 ? (
                <ul className="feedbackShotList">
                  {screenshots.map((shot, index) => (
                    <li key={shot.kind === 'upload' ? shot.key : shot.url}>
                      {shot.kind === 'upload' ? (
                        <a href={screenshotViewUrl(shot.key)} target="_blank" rel="noreferrer">
                          已上传截图 {index + 1}
                        </a>
                      ) : (
                        <a href={shot.url} target="_blank" rel="noreferrer noopener">
                          截图链接 {index + 1}
                        </a>
                      )}
                      <button
                        type="button"
                        className="parentTextLink"
                        onClick={() =>
                          setScreenshots((current) => current.filter((_, i) => i !== index))
                        }
                      >
                        移除
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {roomLeft > 0 ? (
                <div className="feedbackShotActions">
                  {meta.uploadEnabled ? (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void handleUpload(file);
                        }}
                      />
                      <button
                        type="button"
                        className="parentSecondaryAction"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {uploading ? '上传中…' : '上传截图'}
                      </button>
                    </>
                  ) : null}
                  <div className="feedbackLinkRow">
                    <input
                      type="url"
                      value={linkDraft}
                      placeholder="或粘贴截图链接 https://…"
                      onChange={(event) => setLinkDraft(event.target.value)}
                    />
                    <button
                      type="button"
                      className="parentSecondaryAction"
                      disabled={!linkDraft.trim()}
                      onClick={handleAddLink}
                    >
                      添加截图链接
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <details className="feedbackContextNote">
              <summary>会一起发给老师的信息</summary>
              <ul>
                <li>所在页面：{path}</li>
                {context?.viewMode ? <li>教室显示：{context.viewMode.toUpperCase()}</li> : null}
                {context?.enrollmentStatus ? <li>入园状态：{context.enrollmentStatus}</li> : null}
                {context?.readiness ? <li>进度灯：{context.readiness}</li> : null}
                <li>浏览器信息</li>
              </ul>
              <p>不会发送任何密钥、入园码或连接密钥。</p>
            </details>

            {error ? <p className="feedbackError">{error}</p> : null}
            <div className="feedbackActions">
              <button type="button" className="parentSecondaryAction" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="parentPrimaryAction"
                disabled={busy || uploading || !categoryId}
                onClick={() => void handleSubmit()}
              >
                {busy ? '发送中…' : '发给老师'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
