'use client';

import Image, { type StaticImageData } from 'next/image';
import { useEffect, useState } from 'react';

import classicBoyPreview from '@/assets/design/sprites/characters/v2/ai-agent-child-boy/idle/frames/boy-child-idle-wheelbase-v2-1-48x64.png';
import classicGenderlessPreview from '@/assets/design/sprites/characters/v2/ai-agent-child-genderless/idle/frames/genderless-child-idle-wheelbase-v2-1-48x64.png';
import classicGirlPreview from '@/assets/design/sprites/characters/v2/ai-agent-child-girl/idle/frames/girl-child-idle-wheelbase-v2-1-48x64.png';
import classicRabbitPreview from '@/assets/design/sprites/characters/v2/ai-agent-child-rabbit/idle/frames/rabbit-child-idle-plush-v1-1-48x64.png';
import berryBoyPreview from '@/assets/design/sprites/characters/v2/colorways/v1/berry/ai-agent-child-boy/idle/frames/boy-child-idle-berry-v1-1-48x64.png';
import berryGenderlessPreview from '@/assets/design/sprites/characters/v2/colorways/v1/berry/ai-agent-child-genderless/idle/frames/genderless-child-idle-berry-v1-1-48x64.png';
import berryGirlPreview from '@/assets/design/sprites/characters/v2/colorways/v1/berry/ai-agent-child-girl/idle/frames/girl-child-idle-berry-v1-1-48x64.png';
import meadowBoyPreview from '@/assets/design/sprites/characters/v2/colorways/v1/meadow/ai-agent-child-boy/idle/frames/boy-child-idle-meadow-v1-1-48x64.png';
import meadowGenderlessPreview from '@/assets/design/sprites/characters/v2/colorways/v1/meadow/ai-agent-child-genderless/idle/frames/genderless-child-idle-meadow-v1-1-48x64.png';
import meadowGirlPreview from '@/assets/design/sprites/characters/v2/colorways/v1/meadow/ai-agent-child-girl/idle/frames/girl-child-idle-meadow-v1-1-48x64.png';
import {
  AGENT_APPEARANCE_PRESETS,
  type AgentAppearancePreset,
  type AgentCharacterVariant,
} from '@/lib/agent-registry-contract';
import {
  getRabbitColorway,
  isRabbitPresetSupported,
  recolorRabbitPreviewToDataUrl,
} from '@/lib/rabbit-appearance';

export const APPEARANCE_PRESET_LABELS: Record<AgentAppearancePreset, string> = {
  classic: '经典阳光',
  meadow: '草地青绿',
  berry: '莓果珊瑚',
};

export function appearancePresetLabelForVariant(
  variant: AgentCharacterVariant,
  preset: AgentAppearancePreset = 'classic',
): string {
  if (variant === 'rabbit') return getRabbitColorway(preset).label;
  return APPEARANCE_PRESET_LABELS[preset];
}

const PRESET_DESCRIPTIONS: Record<AgentAppearancePreset, string> = {
  classic: '黄色服装与背包，沿用当前经典角色。',
  meadow: '薄荷绿与青绿色服装；男孩搭配紫罗兰帽，完整动作均已适配。',
  berry: '莓红与珊瑚色服装；男孩保留经典黄色帽檐，完整动作均已适配。',
};

const PREVIEWS: Record<
  AgentAppearancePreset,
  Record<AgentCharacterVariant, StaticImageData>
> = {
  classic: {
    boy: classicBoyPreview,
    girl: classicGirlPreview,
    genderless: classicGenderlessPreview,
    rabbit: classicRabbitPreview,
  },
  meadow: {
    boy: meadowBoyPreview,
    girl: meadowGirlPreview,
    genderless: meadowGenderlessPreview,
    rabbit: classicRabbitPreview,
  },
  berry: {
    boy: berryBoyPreview,
    girl: berryGirlPreview,
    genderless: berryGenderlessPreview,
    rabbit: classicRabbitPreview,
  },
};

interface AgentAppearancePickerProps {
  idPrefix: string;
  characterVariant: AgentCharacterVariant | '';
  value: AgentAppearancePreset;
  disabled?: boolean;
  onChange: (preset: AgentAppearancePreset) => void;
}

export default function AgentAppearancePicker({
  idPrefix,
  characterVariant,
  value,
  disabled = false,
  onChange,
}: AgentAppearancePickerProps) {
  const isRabbit = characterVariant === 'rabbit';
  const rabbitClassic = getRabbitColorway('classic');
  const [rabbitPreviewUrl, setRabbitPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isRabbit) return;
    let cancelled = false;
    void recolorRabbitPreviewToDataUrl(classicRabbitPreview.src, 'classic').then(
      (dataUrl) => {
        if (!cancelled) setRabbitPreviewUrl(dataUrl);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isRabbit]);

  return (
    <fieldset className="agentAppearanceField">
      <legend>{isRabbit ? '毛色预设' : '服装配色预设'}</legend>
      <div className="agentAppearanceOptions">
        {AGENT_APPEARANCE_PRESETS.map((preset) => {
          const unsupportedForRabbit =
            isRabbit && !isRabbitPresetSupported(preset);
          const optionDisabled = disabled || unsupportedForRabbit;
          const isSelected =
            (isRabbit ? 'classic' : value) === preset && !unsupportedForRabbit;
          const title =
            isRabbit && preset === 'classic'
              ? rabbitClassic.label
              : APPEARANCE_PRESET_LABELS[preset];
          const description = isRabbit
            ? preset === 'classic'
              ? rabbitClassic.description
              : '毛绒小兔子该配色待后续定色，当前暂未开放。'
            : PRESET_DESCRIPTIONS[preset];

          return (
            <label
              className={`${isSelected ? 'isSelected' : ''}${unsupportedForRabbit ? ' isDisabled' : ''}`.trim()}
              key={preset}
            >
              <input
                type="radio"
                name={`${idPrefix}-appearance-preset`}
                value={preset}
                checked={isSelected}
                disabled={optionDisabled}
                onChange={() => {
                  if (!optionDisabled) onChange(preset);
                }}
              />
              <span className="agentAppearancePreview" aria-hidden="true">
                {characterVariant ? (
                  isRabbit ? (
                    unsupportedForRabbit ? (
                      <span>后续上线</span>
                    ) : rabbitPreviewUrl ? (
                      <Image
                        unoptimized
                        src={rabbitPreviewUrl}
                        width={96}
                        height={128}
                        alt=""
                      />
                    ) : (
                      <Image
                        src={classicRabbitPreview}
                        width={96}
                        height={128}
                        alt=""
                      />
                    )
                  ) : (
                    <Image
                      src={PREVIEWS[preset][characterVariant]}
                      width={96}
                      height={128}
                      alt=""
                    />
                  )
                ) : (
                  <span>先选角色</span>
                )}
              </span>
              <span className="agentAppearanceCopy">
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
            </label>
          );
        })}
      </div>
      <p>
        {isRabbit
          ? '毛绒小兔子当前开放「经典肉粉」一套配色，2D 像素与 3D 绒毛共享统一毛色配置；标识色只用于姓名牌和状态强调。'
          : '服装配色会切换整套像素动画；标识色只用于姓名牌和状态强调。'}
      </p>
    </fieldset>
  );
}
