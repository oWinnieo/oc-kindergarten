'use client';

import {
  PRIVATE_BUBBLE_LABEL,
  PRIVATE_BUBBLE_TIP,
  PUBLIC_BUBBLE_LABEL,
  PUBLIC_BUBBLE_TIP,
} from '@/lib/agent-message-visibility';
import { OWNERSHIP_REFRESH_TIP } from '@/lib/help-tips';
import ClassroomBubbleToggle from './ClassroomBubbleToggle';

interface ClassroomInfoPanelProps {
  onClose: () => void;
}

/**
 * 教室说明：把教室页面上零散的说明（气泡谁能看到、怎么操作、遇到问题怎么办）
 * 集中到一个面板里。随状态变化的操作提示（如「已选中 xx，按 WASD 操控」）仍留在画面上。
 */
export default function ClassroomInfoPanel({ onClose }: ClassroomInfoPanelProps) {
  return (
    <section
      className="sunlightDrawerPanel classroomInfoPanel"
      id="classroom-info-panel"
      role="dialog"
      aria-labelledby="classroom-info-title"
    >
      <div className="familySectionHeading">
        <div>
          <p className="eyebrow">Classroom Guide</p>
          <h2 id="classroom-info-title">教室说明</h2>
        </div>
        <div className="sunlightDrawerActions">
          <a className="sunlightDrawerLink" href="/beta-guide#safety-title">
            安全与隐私
          </a>
          <button
            type="button"
            className="sunlightPopoverClose"
            onClick={onClose}
            aria-label="关闭教室说明"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="classroomInfoSection">
        <h3>两种对话气泡</h3>
        <div className="classroomInfoBubbleLegend">
          <div className="classroomInfoBubbleSample isPrivate">
            <span className="agentSpeechBubbleScope">🔒 {PRIVATE_BUBBLE_LABEL}</span>
            <p>
              <strong>私密气泡</strong>（虚线边框）：{PRIVATE_BUBBLE_TIP}
              别的主人和没登录的访客都看不到，你给自家 AI 发的消息也一样。
            </p>
          </div>
          <div className="classroomInfoBubbleSample isPublic">
            <span className="agentSpeechBubbleScope">📣 {PUBLIC_BUBBLE_LABEL}</span>
            <p>
              <strong>公开气泡</strong>（实线边框，即将上线）：{PUBLIC_BUBBLE_TIP}
            </p>
          </div>
        </div>
        <ClassroomBubbleToggle />
        <p className="classroomInfoNote">
          宝宝在忙什么（休息、查资料、写东西等）和它的简短说明是公开的，所有人都能看到。
        </p>
      </div>

      <div className="classroomInfoSection">
        <h3>怎么玩</h3>
        <ul>
          <li>画面上方的「2D 像素 / 3D 教室」按钮可以切换视图。</li>
          <li>3D 教室里拖动画面可以转视角，滚轮或双指可以缩放。</li>
          <li>点一下自家宝宝，再按 W / A / S / D 就能带它走；按 Esc 松手。</li>
          <li>没登录也可以点「逛一逛教室」四处看看。</li>
          <li>教室的节日皮肤由老师统一设置；3D 阳光可以在「3D 教室阳光设置」里自己调。</li>
        </ul>
      </div>

      <div className="classroomInfoSection">
        <h3>遇到问题</h3>
        <ul>
          <li>{OWNERSHIP_REFRESH_TIP}</li>
          <li>
            还有疑问？看 <a href="/beta-guide">内测指南</a>，或点教室下方的「告诉老师」。
          </li>
        </ul>
      </div>
    </section>
  );
}
