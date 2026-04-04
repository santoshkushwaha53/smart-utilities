export type VoiceStudioMode = 'single' | 'story' | 'dialogue';

export interface VoiceStudioSectionRequest {
  id?: string;
  label: string;
  text: string;
  voiceStyle: string;
  ageGroup: string;
  tone: string;
  speed: number;
  pitch: number;
  pause: number;
  characterName?: string;
}

export interface VoiceStudioGenerateRequest {
  title: string;
  mode: VoiceStudioMode;
  sections: VoiceStudioSectionRequest[];
  outputFormat: 'mp3' | 'wav' | 'opus';
  provider: 'openai';
  providerModel?: string;
}

export interface VoiceStudioAudioClip {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  audioBase64: string;
  textPreview: string;
  durationEstimateSec: number;
  providerVoice: string;
}

export interface VoiceStudioGenerateResponse {
  ok: boolean;
  title: string;
  mode: VoiceStudioMode;
  provider: string;
  model: string;
  outputFormat: string;
  clips: VoiceStudioAudioClip[];
  combinedAudioBase64?: string | null;
  combinedMimeType?: string | null;
  combinedFileName?: string | null;
  note?: string;
}
