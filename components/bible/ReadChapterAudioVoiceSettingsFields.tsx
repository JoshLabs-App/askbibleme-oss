"use client";

import { useMemo } from "react";
import { ReadBibleSettingsSelect } from "@/components/bible/ReadBibleSettingsSelect";
import { useCuvChapterAudioVoice } from "@/components/bible/CuvChapterAudioVoiceContext";
import { useReadBibleTranslationSettings } from "@/components/bible/ReadBibleTypographyProvider";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useSwitchChapterVoice } from "@/components/bible/use-switch-chapter-voice";
import { translationSupportsChapterAudio, translationSupportsStoryVoice } from "@/lib/bible/read-chapter-audio";
import {
  translationUsesKjvChapterAudio,
  translationUsesWebChapterAudio,
} from "@/lib/bible/web-chapter-audio";
import {
  CUV_CHAPTER_AUDIO_VOICES,
  isStoryVoiceId,
  type CuvChapterAudioVoiceId,
} from "@/lib/bible/cuv-chapter-audio-voices";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** 阅读设置弹层：整章朗读语音（普通话 / 潮州语新约 / 故事版 / 潮语讲古版）。 */
export function ReadChapterAudioVoiceSettingsFields({ open, onOpenChange }: Props) {
  const { t } = useLocale();
  const { voiceId } = useCuvChapterAudioVoice();
  const switchVoice = useSwitchChapterVoice();
  const { chapterAudioTranslationId } = useReadBibleTranslationSettings();

  const primarySupportsAudio = translationSupportsChapterAudio(chapterAudioTranslationId, voiceId);
  const storyAvailable = translationSupportsStoryVoice(chapterAudioTranslationId);
  const webAudioOnly = translationUsesWebChapterAudio(chapterAudioTranslationId);
  const kjvAudioOnly = translationUsesKjvChapterAudio(chapterAudioTranslationId);

  const voiceOptions = useMemo(
    () =>
      CUV_CHAPTER_AUDIO_VOICES.filter((v) => !isStoryVoiceId(v.id) || storyAvailable).map((v) => ({
        id: v.id,
        label: t(v.labelKey),
      })),
    [storyAvailable, t],
  );

  const voiceDisplay = voiceOptions.find((o) => o.id === voiceId)?.label ?? "";

  const onSelectVoice = (next: string) => switchVoice(next as CuvChapterAudioVoiceId);

  return (
    <>
      {!webAudioOnly ? (
        <>
          <p className="read-bible-settings-field-label">
            {t("pages.read.typography.chapterAudioVoiceLabel")}
          </p>
          <ReadBibleSettingsSelect
            value={voiceId}
            options={voiceOptions}
            open={open}
            onOpenChange={onOpenChange}
            ariaLabel={`${t("pages.read.typography.chapterAudioVoiceLabel")} ${voiceDisplay}`}
            onSelect={onSelectVoice}
          />
        </>
      ) : null}
      <p className="mt-2 text-[11px] leading-snug text-[var(--ab-ink-secondary)]">
        {webAudioOnly
          ? t(
              kjvAudioOnly
                ? "pages.read.typography.chapterAudioVoiceHintKjv"
                : "pages.read.typography.chapterAudioVoiceHintWebEn",
            )
          : primarySupportsAudio
            ? t("pages.read.typography.chapterAudioVoiceHint")
            : t(
                storyAvailable
                  ? "pages.read.typography.chapterAudioVoiceHintStoryOnly"
                  : "pages.read.typography.chapterAudioVoiceHintNonCuv",
              )}
      </p>
      {/* 生成的朗读只出现在这一组语音（WEB / KJV 是真实录音，不写这句）；全站仅此一处统一说明 */}
      {!webAudioOnly ? (
        <p className="text-[11px] leading-snug text-[var(--ab-ink-secondary)]">
          {t("pages.read.typography.chapterAudioGeneratedHint")}
        </p>
      ) : null}
    </>
  );
}
