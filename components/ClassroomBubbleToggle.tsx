'use client';

import { useEffect, useState } from 'react';

import {
  loadShowChatBubbles,
  saveShowChatBubbles,
  subscribeShowChatBubbles,
} from '@/lib/classroom-bubble-preference';

/** 「显示对话气泡」开关：教室说明面板和「我的宝宝团」共用。 */
export default function ClassroomBubbleToggle() {
  const [show, setShow] = useState(true);

  useEffect(() => {
    setShow(loadShowChatBubbles());
    return subscribeShowChatBubbles(setShow);
  }, []);

  return (
    <label className="classroomBubbleToggle">
      <input
        type="checkbox"
        role="switch"
        checked={show}
        aria-checked={show}
        onChange={(event) => setShow(saveShowChatBubbles(event.target.checked))}
      />
      <span>
        <strong>在教室里显示我的宝宝的对话气泡</strong>
        <small>
          {show
            ? '已开启：你和宝宝的对话会以「🔒 仅你可见」的气泡出现在教室里。'
            : '已关闭：教室里不再显示你和宝宝的对话气泡和消息通知。'}
          这个开关只影响你自己这个浏览器的显示，别人本来就看不到这些对话。
        </small>
      </span>
    </label>
  );
}
