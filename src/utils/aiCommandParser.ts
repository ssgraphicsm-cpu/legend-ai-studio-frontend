import {AiChatMessage, AspectRatio, FilterPreset, PlaybackSpeed} from '../types/editor';

export function parseNaturalLanguageAction(
  userPrompt: string
): AiChatMessage['suggestedAction'] | undefined {
  const text = userPrompt.toLowerCase();

  // Aspect ratio changes
  if (text.includes('9:16') || text.includes('vertical') || text.includes('reels') || text.includes('tiktok') || text.includes('shorts')) {
    return {
      label: 'Set Canvas to 9:16 Vertical',
      type: 'set-aspect-ratio',
      payload: {aspectRatio: '9:16' as AspectRatio},
    };
  }
  if (text.includes('16:9') || text.includes('widescreen') || text.includes('youtube')) {
    return {
      label: 'Set Canvas to 16:9 Widescreen',
      type: 'set-aspect-ratio',
      payload: {aspectRatio: '16:9' as AspectRatio},
    };
  }
  if (text.includes('1:1') || text.includes('square')) {
    return {
      label: 'Set Canvas to 1:1 Square',
      type: 'set-aspect-ratio',
      payload: {aspectRatio: '1:1' as AspectRatio},
    };
  }
  if (text.includes('21:9') || text.includes('ultrawide') || text.includes('cinema')) {
    return {
      label: 'Set Canvas to 21:9 Cinema',
      type: 'set-aspect-ratio',
      payload: {aspectRatio: '21:9' as AspectRatio},
    };
  }

  // Split at playhead
  if (text.includes('split') && (text.includes('clip') || text.includes('playhead') || text.includes('cut'))) {
    return {
      label: 'Split Clip at Playhead',
      type: 'split-at-playhead',
      payload: {},
    };
  }

  // Speed adjustments
  const speedMatch = text.match(/(0\.25|0\.5|1\.5|2|4)x/);
  if (speedMatch) {
    const spd = Number(speedMatch[1]) as PlaybackSpeed;
    return {
      label: `Set Selected Clip Speed to ${spd}x`,
      type: 'set-speed',
      payload: {speed: spd},
    };
  }

  // Color filter presets
  const filterPairs: Array<[string, FilterPreset, string]> = [
    ['noir', 'noir', 'Apply Noir Monochrome Filter'],
    ['black and white', 'noir', 'Apply Noir Monochrome Filter'],
    ['cinematic', 'cinematic', 'Apply Cinematic Grade'],
    ['vivid', 'vivid', 'Apply Vivid Color Boost'],
    ['warm', 'warm', 'Apply Warm Film Tone'],
    ['cool', 'cool', 'Apply Cool Slate Grade'],
  ];
  for (const [keyword, preset, label] of filterPairs) {
    if (text.includes(keyword)) {
      return {
        label,
        type: 'apply-filter',
        payload: {filterPreset: preset},
      };
    }
  }

  // Add title text
  const titleMatch = userPrompt.match(/(?:add|create|insert)\s+(?:a\s+)?(?:title|text)\s+(?:saying|reading|with|:)?\s*["“]?([^"”\n]{2,60})["”]?/i);
  if (titleMatch && titleMatch[1]) {
    return {
      label: `Add Title "${titleMatch[1].trim()}"`,
      type: 'add-text',
      payload: {text: titleMatch[1].trim()},
    };
  }

  // Multilingual auto video editing trigger
  if (
    text.includes('meri video edit') ||
    text.includes('video edit kar') ||
    text.includes('auto edit') ||
    text.includes('ایڈٹ')
  ) {
    return {
      label: 'Open AI Auto Video Editor',
      type: 'open-auto-editor',
      payload: {instruction: userPrompt},
    };
  }

  return undefined;
}
