import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface VoiceStyleOption {
  id: string;
  label: string;
  vibe: string;
  desc: string;
}

interface PresetOption {
  id: string;
  label: string;
  summary: string;
}

interface SceneBlock {
  id: string;
  title: string;
  role: 'intro' | 'narrator' | 'character' | 'dialogue' | 'outro';
  characterName: string;
  voiceStyle: string;
  ageGroup: string;
  tone: string;
  speed: number;
  pitch: number;
  pause: number;
  text: string;
}

interface DialogueSpeaker {
  name: string;
  voiceStyle: string;
  ageGroup: string;
  tone: string;
  speed: number;
  pitch: number;
}

interface DialogueLine {
  id: string;
  speaker: 'A' | 'B' | 'N';
  text: string;
}

interface OutputSection {
  label: string;
  text: string;
  durationSec: number;
}

interface OutputState {
  title: string;
  mode: 'single' | 'story' | 'dialogue';
  sections: OutputSection[];
  totalDurationSec: number;
  generatedAt: Date;
  note: string;
}

@Component({
  selector: 'app-ai-voice-story-studio',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-voice-story-studio.page.html',
  styleUrls: ['./ai-voice-story-studio.page.scss'],
})
export class AiVoiceStoryStudioPage implements OnInit, OnDestroy {
  readonly pageTitle = 'AI Voice Story Studio';
  readonly pageSubtitle =
    'Turn scripts into polished story narration, character dialogue, and creator-ready voice flows in one clean studio.';

  readonly trustBadges = [
    'Privacy-aware workflow',
    'Story scene composer',
    'Browser voice preview',
    'Creator-friendly controls',
  ];

  readonly modeOptions = [
    { id: 'single', label: 'Single Voice', hint: 'One polished narrator flow' },
    { id: 'story', label: 'Story Mode', hint: 'Multi-scene story builder' },
    { id: 'dialogue', label: 'Character Dialogue', hint: 'Back-and-forth conversation flow' },
  ] as const;

  mode: 'single' | 'story' | 'dialogue' = 'single';

  readonly voiceStyles: VoiceStyleOption[] = [
    { id: 'story-narrator', label: 'Story Narrator', vibe: 'Balanced', desc: 'Clear storytelling voice for general narration.' },
    { id: 'kids-story', label: 'Kids Story Voice', vibe: 'Playful', desc: 'Warm, friendly, and easy to follow.' },
    { id: 'male-calm', label: 'Male Calm', vibe: 'Steady', desc: 'Relaxed and grounded for explainers or narration.' },
    { id: 'female-warm', label: 'Female Warm', vibe: 'Welcoming', desc: 'Soft and polished for creator-friendly voiceovers.' },
    { id: 'young-voice', label: 'Young Voice', vibe: 'Fresh', desc: 'Lighter tone for modern or upbeat content.' },
    { id: 'elder-voice', label: 'Elder Voice', vibe: 'Wise', desc: 'More mature tone for depth and character.' },
    { id: 'energetic', label: 'Energetic Voice', vibe: 'High energy', desc: 'Ideal for social content and fast hooks.' },
    { id: 'emotional', label: 'Emotional Voice', vibe: 'Expressive', desc: 'For heartfelt scenes and emotional storytelling.' },
    { id: 'dramatic', label: 'Dramatic Voice', vibe: 'Cinematic', desc: 'Adds intensity to strong story moments.' },
    { id: 'documentary', label: 'Documentary Voice', vibe: 'Professional', desc: 'Good for educational and factual content.' },
    { id: 'teacher', label: 'Teacher Voice', vibe: 'Guided', desc: 'Clear pacing for learning and explanations.' },
    { id: 'fantasy', label: 'Fantasy Character Voice', vibe: 'Imaginative', desc: 'Fun for magical scenes and fantasy scripts.' },
    { id: 'bedtime', label: 'Soft Bedtime Story Voice', vibe: 'Gentle', desc: 'Slow, soft, and comforting.' },
  ];

  readonly ageGroups = ['Kids', 'Teen', 'Adult', 'Senior'];
  readonly tones = ['Warm', 'Neutral', 'Happy', 'Soft', 'Dramatic', 'Confident', 'Calm', 'Excited'];
  readonly emphasisModes = ['Natural', 'Soft emphasis', 'Story emphasis', 'Teaching emphasis'];

  readonly presets: PresetOption[] = [
    { id: 'bedtime', label: 'Bedtime Story', summary: 'Gentle pace, warm narrator, cozy wording.' },
    { id: 'kids-learning', label: 'Kids Learning', summary: 'Clear and playful educational delivery.' },
    { id: 'fantasy', label: 'Fantasy Story', summary: 'Narrator with vivid character moments.' },
    { id: 'documentary', label: 'Documentary', summary: 'Steady factual tone for explainers.' },
    { id: 'product', label: 'Product Explainer', summary: 'Modern clean voiceover for tools or demos.' },
  ];

  single = {
    text:
      'Once upon a time, a small creator opened SmartUtilitiesAI and turned simple text into a polished story voice that felt ready for video.',
    voiceStyle: 'story-narrator',
    ageGroup: 'Adult',
    tone: 'Warm',
    emphasisMode: 'Natural',
    speed: 1,
    pitch: 1,
    pause: 0.35,
    pronunciationHints: '',
    sceneNotes: '',
  };

  storyScenes: SceneBlock[] = [
    {
      id: this.createId(),
      title: 'Opening Scene',
      role: 'narrator',
      characterName: 'Narrator',
      voiceStyle: 'story-narrator',
      ageGroup: 'Adult',
      tone: 'Warm',
      speed: 1,
      pitch: 1,
      pause: 0.35,
      text: 'In a quiet village, the sky turned gold as children gathered to hear a magical story.',
    },
    {
      id: this.createId(),
      title: 'Character Moment',
      role: 'character',
      characterName: 'Milo',
      voiceStyle: 'young-voice',
      ageGroup: 'Teen',
      tone: 'Happy',
      speed: 1.04,
      pitch: 1.08,
      pause: 0.25,
      text: 'I know there is something special hidden beyond the hill, and I want to find it before sunset.',
    },
  ];

  dialogue = {
    speakerA: {
      name: 'Asha',
      voiceStyle: 'female-warm',
      ageGroup: 'Adult',
      tone: 'Confident',
      speed: 1,
      pitch: 1,
    } as DialogueSpeaker,
    speakerB: {
      name: 'Noah',
      voiceStyle: 'male-calm',
      ageGroup: 'Adult',
      tone: 'Calm',
      speed: 0.98,
      pitch: 0.95,
    } as DialogueSpeaker,
    narrator: {
      name: 'Narrator',
      voiceStyle: 'documentary',
      ageGroup: 'Adult',
      tone: 'Neutral',
      speed: 1,
      pitch: 1,
    } as DialogueSpeaker,
    lines: [
      { id: this.createId(), speaker: 'A', text: 'We should make the intro feel warm and inviting.' },
      { id: this.createId(), speaker: 'B', text: 'Then we can transition into the key story moment.' },
      { id: this.createId(), speaker: 'N', text: 'The team refined the script until every line felt smooth on screen.' },
    ] as DialogueLine[],
  };

  useCases = [
    {
      title: 'Story videos',
      desc: 'Build narration and character voices for short or long-form story content.',
      icon: '📖',
    },
    {
      title: 'Kids narration',
      desc: 'Create friendly voice flows for educational or bedtime content.',
      icon: '🧸',
    },
    {
      title: 'YouTube voiceovers',
      desc: 'Prepare polished scripts for explainers, walkthroughs, and creator videos.',
      icon: '🎬',
    },
    {
      title: 'Product explainers',
      desc: 'Turn tool descriptions into guided audio-ready video scripts.',
      icon: '🚀',
    },
    {
      title: 'Audiobook scenes',
      desc: 'Split narration into scenes and shape the pacing block by block.',
      icon: '🎧',
    },
    {
      title: 'Character storytelling',
      desc: 'Compose back-and-forth dialogue without losing structure.',
      icon: '🎭',
    },
  ];

  faqs = [
    {
      q: 'Can I create multiple voices for one story?',
      a: 'Yes. Story Mode lets you assign different styles, tones, and pacing to each scene or character block.',
    },
    {
      q: 'Can I make narration for kids videos?',
      a: 'Yes. You can choose softer voice styles, lighter tone presets, and age-group friendly pacing for kids-focused content.',
    },
    {
      q: 'Can I preview each scene before combining the story?',
      a: 'Yes. Each scene includes its own preview action, and you can also preview the full story flow.',
    },
    {
      q: 'Can I use this for video voiceovers?',
      a: 'Yes. The page is designed for video-ready script preparation, scene planning, and guided voice preview workflows.',
    },
    {
      q: 'Does this support celebrity or real-person voice cloning?',
      a: 'No. This page is designed for original synthetic voice styles only, not real-person imitation or impersonation.',
    },
  ];

  outputState: OutputState | null = null;
  statusText = 'Ready to shape your next voice flow.';
  browserVoicePreviewAvailable = false;
  voices: SpeechSynthesisVoice[] = [];

  ngOnInit(): void {
    this.browserVoicePreviewAvailable =
      typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

    if (this.browserVoicePreviewAvailable) {
      this.loadVoices();
      window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
    }
  }

  ngOnDestroy(): void {
    if (this.browserVoicePreviewAvailable) {
      window.speechSynthesis.cancel();
    }
  }

  get singleCharCount(): number {
    return this.single.text.trim().length;
  }

  get singleWordCount(): number {
    return this.countWords(this.single.text);
  }

  get singleReadDurationSec(): number {
    return this.estimateDurationSec(this.single.text, this.single.speed);
  }

  get storyTotalDurationSec(): number {
    return this.storyScenes.reduce((sum, scene) => sum + this.estimateDurationSec(scene.text, scene.speed), 0);
  }

  get dialogueTotalDurationSec(): number {
    return this.dialogue.lines.reduce((sum, line) => {
      const speaker = this.getDialogueSpeaker(line.speaker);
      return sum + this.estimateDurationSec(line.text, speaker.speed);
    }, 0);
  }

  setMode(mode: 'single' | 'story' | 'dialogue'): void {
    this.mode = mode;
    this.statusText =
      mode === 'single'
        ? 'Single voice mode is ready.'
        : mode === 'story'
          ? 'Story mode is ready for scene-by-scene narration.'
          : 'Character dialogue mode is ready.';
  }

  clearSingleText(): void {
    this.single.text = '';
    this.statusText = 'Text cleared. Paste a new script to continue.';
  }

  loadSingleSample(): void {
    this.single.text =
      'Welcome to SmartUtilitiesAI, where creators can draft story narration, shape the tone, preview the flow, and prepare polished voice scripts for video.';
    this.single.voiceStyle = 'female-warm';
    this.single.ageGroup = 'Adult';
    this.single.tone = 'Confident';
    this.single.speed = 1;
    this.single.pitch = 1;
    this.single.pause = 0.3;
    this.statusText = 'Demo script loaded into Single Voice mode.';
  }

  applyPreset(presetId: string): void {
    switch (presetId) {
      case 'bedtime':
        this.single.voiceStyle = 'bedtime';
        this.single.tone = 'Soft';
        this.single.speed = 0.92;
        this.single.pitch = 0.98;
        this.single.text =
          'The moon watched over the little town as every window grew quiet, and one by one, the stars brightened above the rooftops.';
        break;
      case 'kids-learning':
        this.single.voiceStyle = 'teacher';
        this.single.tone = 'Happy';
        this.single.speed = 1;
        this.single.pitch = 1.06;
        this.single.text =
          'Today we are going to learn how stories become videos by combining words, voice, pacing, and imagination.';
        break;
      case 'fantasy':
        this.single.voiceStyle = 'fantasy';
        this.single.tone = 'Dramatic';
        this.single.speed = 0.98;
        this.single.pitch = 1.04;
        this.single.text =
          'At the edge of the silver forest, a glowing gate appeared where no path had ever stood before.';
        break;
      case 'documentary':
        this.single.voiceStyle = 'documentary';
        this.single.tone = 'Neutral';
        this.single.speed = 0.97;
        this.single.pitch = 0.98;
        this.single.text =
          'This sequence explains how creators can structure narration into clear sections for better timing and stronger viewer retention.';
        break;
      case 'product':
        this.single.voiceStyle = 'energetic';
        this.single.tone = 'Confident';
        this.single.speed = 1.03;
        this.single.pitch = 1;
        this.single.text =
          'Create sharper voiceovers for demos, reels, explainers, and launch videos with a cleaner creator workflow.';
        break;
      default:
        break;
    }

    this.statusText = 'Preset applied.';
  }

  previewSingle(): void {
    const text = this.single.text.trim();
    if (!text) {
      this.statusText = 'Add some text first to preview the voice.';
      return;
    }

    this.speakText(text, this.single.voiceStyle, this.single.ageGroup, this.single.speed, this.single.pitch);
    this.statusText = 'Previewing current single voice settings.';
  }

  generateSingle(): void {
    const text = this.single.text.trim();
    if (!text) {
      this.statusText = 'Enter some text first to create a voice-ready output.';
      return;
    }

    this.outputState = {
      title: 'Single Voice Output',
      mode: 'single',
      generatedAt: new Date(),
      totalDurationSec: this.estimateDurationSec(text, this.single.speed),
      sections: [
        {
          label: this.getVoiceLabel(this.single.voiceStyle),
          text,
          durationSec: this.estimateDurationSec(text, this.single.speed),
        },
      ],
      note:
        this.browserVoicePreviewAvailable
          ? 'Preview is available through the browser speech engine. Export can be connected later to your preferred TTS/audio pipeline.'
          : 'Browser voice preview is not available on this device. The page UI is still ready for TTS engine integration.',
    };

    this.statusText = 'Single voice output prepared.';
  }

  addScene(role: SceneBlock['role'] = 'character'): void {
    this.storyScenes.push({
      id: this.createId(),
      title: role === 'narrator' ? 'Narration Scene' : role === 'intro' ? 'Intro Scene' : role === 'outro' ? 'Outro Scene' : 'Character Scene',
      role,
      characterName: role === 'character' ? `Character ${this.storyScenes.length}` : 'Narrator',
      voiceStyle: role === 'character' ? 'young-voice' : 'story-narrator',
      ageGroup: 'Adult',
      tone: role === 'character' ? 'Happy' : 'Warm',
      speed: 1,
      pitch: 1,
      pause: 0.35,
      text: '',
    });

    this.statusText = 'New scene added.';
  }

  duplicateScene(index: number): void {
    const current = this.storyScenes[index];
    this.storyScenes.splice(index + 1, 0, {
      ...current,
      id: this.createId(),
      title: `${current.title} Copy`,
    });
    this.statusText = 'Scene duplicated.';
  }

  removeScene(index: number): void {
    if (this.storyScenes.length === 1) {
      this.statusText = 'Keep at least one scene in the story.';
      return;
    }

    this.storyScenes.splice(index, 1);
    this.statusText = 'Scene removed.';
  }

  moveSceneUp(index: number): void {
    if (index === 0) return;
    [this.storyScenes[index - 1], this.storyScenes[index]] = [this.storyScenes[index], this.storyScenes[index - 1]];
    this.statusText = 'Scene moved up.';
  }

  moveSceneDown(index: number): void {
    if (index >= this.storyScenes.length - 1) return;
    [this.storyScenes[index + 1], this.storyScenes[index]] = [this.storyScenes[index], this.storyScenes[index + 1]];
    this.statusText = 'Scene moved down.';
  }

  previewScene(scene: SceneBlock): void {
    if (!scene.text.trim()) {
      this.statusText = 'Add scene text first to preview it.';
      return;
    }

    this.speakText(scene.text, scene.voiceStyle, scene.ageGroup, scene.speed, scene.pitch);
    this.statusText = `Previewing ${scene.title}.`;
  }

  previewStoryFlow(): void {
    const filledScenes = this.storyScenes.filter((scene) => scene.text.trim());
    if (!filledScenes.length) {
      this.statusText = 'Add scene text first to preview the full story.';
      return;
    }

    if (!this.browserVoicePreviewAvailable) {
      this.statusText = 'Browser voice preview is not available on this device.';
      return;
    }

    window.speechSynthesis.cancel();
    filledScenes.forEach((scene) => {
      const utterance = this.buildUtterance(scene.text, scene.voiceStyle, scene.ageGroup, scene.speed, scene.pitch);
      window.speechSynthesis.speak(utterance);
    });

    this.statusText = 'Previewing the full story flow.';
  }

  combineStory(): void {
    const sections = this.storyScenes
      .filter((scene) => scene.text.trim())
      .map((scene) => ({
        label: `${scene.title} • ${scene.characterName || 'Narrator'}`,
        text: scene.text.trim(),
        durationSec: this.estimateDurationSec(scene.text, scene.speed),
      }));

    if (!sections.length) {
      this.statusText = 'Add some story text first before combining.';
      return;
    }

    this.outputState = {
      title: 'Story Mode Output',
      mode: 'story',
      generatedAt: new Date(),
      totalDurationSec: sections.reduce((sum, section) => sum + section.durationSec, 0),
      sections,
      note:
        'Story sections are combined into a single planned narration flow. Connect your preferred TTS/export engine later for downloadable audio rendering.',
    };

    this.statusText = 'Story flow combined successfully.';
  }

  loadDemoStory(): void {
    this.storyScenes = [
      {
        id: this.createId(),
        title: 'Intro',
        role: 'intro',
        characterName: 'Narrator',
        voiceStyle: 'bedtime',
        ageGroup: 'Adult',
        tone: 'Soft',
        speed: 0.92,
        pitch: 0.98,
        pause: 0.4,
        text: 'A silver breeze moved through the trees as the little lantern flickered to life on the windowsill.',
      },
      {
        id: this.createId(),
        title: 'Discovery',
        role: 'character',
        characterName: 'Lina',
        voiceStyle: 'young-voice',
        ageGroup: 'Teen',
        tone: 'Happy',
        speed: 1.03,
        pitch: 1.06,
        pause: 0.25,
        text: 'Look at that light. I think the forest is trying to show us something tonight.',
      },
      {
        id: this.createId(),
        title: 'Guide Voice',
        role: 'character',
        characterName: 'Elder Owl',
        voiceStyle: 'elder-voice',
        ageGroup: 'Senior',
        tone: 'Calm',
        speed: 0.94,
        pitch: 0.92,
        pause: 0.35,
        text: 'Follow the glow with patience, and the path will reveal itself when your heart becomes still.',
      },
    ];

    this.mode = 'story';
    this.statusText = 'Demo story loaded.';
  }

  addDialogueLine(speaker: 'A' | 'B' | 'N' = 'A'): void {
    this.dialogue.lines.push({
      id: this.createId(),
      speaker,
      text: '',
    });
    this.statusText = 'Dialogue line added.';
  }

  removeDialogueLine(index: number): void {
    if (this.dialogue.lines.length === 1) {
      this.statusText = 'Keep at least one dialogue line.';
      return;
    }
    this.dialogue.lines.splice(index, 1);
    this.statusText = 'Dialogue line removed.';
  }

  previewDialogueLine(line: DialogueLine): void {
    if (!line.text.trim()) {
      this.statusText = 'Add dialogue text first to preview it.';
      return;
    }

    const speaker = this.getDialogueSpeaker(line.speaker);
    this.speakText(line.text, speaker.voiceStyle, speaker.ageGroup, speaker.speed, speaker.pitch);
    this.statusText = `Previewing ${this.getDialogueSpeakerName(line.speaker)}.`;
  }

  previewDialogueFlow(): void {
    const lines = this.dialogue.lines.filter((line) => line.text.trim());
    if (!lines.length) {
      this.statusText = 'Add dialogue text first to preview the flow.';
      return;
    }

    if (!this.browserVoicePreviewAvailable) {
      this.statusText = 'Browser voice preview is not available on this device.';
      return;
    }

    window.speechSynthesis.cancel();

    lines.forEach((line) => {
      const speaker = this.getDialogueSpeaker(line.speaker);
      const utterance = this.buildUtterance(line.text, speaker.voiceStyle, speaker.ageGroup, speaker.speed, speaker.pitch);
      window.speechSynthesis.speak(utterance);
    });

    this.statusText = 'Previewing full dialogue flow.';
  }

  generateDialogue(): void {
    const sections = this.dialogue.lines
      .filter((line) => line.text.trim())
      .map((line) => ({
        label: this.getDialogueSpeakerName(line.speaker),
        text: line.text.trim(),
        durationSec: this.estimateDurationSec(line.text, this.getDialogueSpeaker(line.speaker).speed),
      }));

    if (!sections.length) {
      this.statusText = 'Add dialogue text first before preparing output.';
      return;
    }

    this.outputState = {
      title: 'Character Dialogue Output',
      mode: 'dialogue',
      generatedAt: new Date(),
      totalDurationSec: sections.reduce((sum, section) => sum + section.durationSec, 0),
      sections,
      note:
        'Dialogue sections are organized and preview-ready. Connect a real voice engine later for downloadable merged audio.',
    };

    this.statusText = 'Dialogue output prepared.';
  }

  stopPreview(): void {
    if (!this.browserVoicePreviewAvailable) return;
    window.speechSynthesis.cancel();
    this.statusText = 'Preview stopped.';
  }

  trackById(_: number, item: { id: string }): string {
    return item.id;
  }

  formatDuration(seconds: number): string {
    if (!seconds || seconds < 1) return '0s';
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  }

  private loadVoices(): void {
    this.voices = window.speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang.toLowerCase().startsWith('en'));
  }

  private speakText(text: string, voiceStyle: string, ageGroup: string, speed: number, pitch: number): void {
    if (!this.browserVoicePreviewAvailable) {
      this.statusText = 'Browser voice preview is not available on this device.';
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = this.buildUtterance(text, voiceStyle, ageGroup, speed, pitch);
    window.speechSynthesis.speak(utterance);
  }

  private buildUtterance(
    text: string,
    voiceStyle: string,
    ageGroup: string,
    speed: number,
    pitch: number,
  ): SpeechSynthesisUtterance {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = this.clamp(speed, 0.7, 1.25);
    utterance.pitch = this.adjustPitchForStyle(this.clamp(pitch, 0.7, 1.3), voiceStyle, ageGroup);
    utterance.volume = 1;

    const selectedVoice = this.pickBrowserVoice(voiceStyle, ageGroup);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }

    return utterance;
  }

  private pickBrowserVoice(voiceStyle: string, ageGroup: string): SpeechSynthesisVoice | null {
    if (!this.voices.length) return null;

    const lowerPreference = `${voiceStyle} ${ageGroup}`.toLowerCase();
    const preferredFemale = ['female', 'warm'].some((token) => lowerPreference.includes(token));
    const preferredMale = lowerPreference.includes('male');
    const preferredYoung = lowerPreference.includes('young') || lowerPreference.includes('kids') || lowerPreference.includes('teen');

    const byName = this.voices.find((voice) => {
      const name = voice.name.toLowerCase();
      if (preferredFemale && /(female|zira|aria|samantha|victoria|ava|susan)/.test(name)) return true;
      if (preferredMale && /(male|david|daniel|alex|fred|tom)/.test(name)) return true;
      if (preferredYoung && /(aria|ava|samantha|google us english)/.test(name)) return true;
      return false;
    });

    return byName ?? this.voices[0] ?? null;
  }

  private adjustPitchForStyle(basePitch: number, voiceStyle: string, ageGroup: string): number {
    let nextPitch = basePitch;

    if (voiceStyle === 'kids-story' || voiceStyle === 'young-voice') nextPitch += 0.08;
    if (voiceStyle === 'elder-voice' || ageGroup === 'Senior') nextPitch -= 0.08;
    if (voiceStyle === 'dramatic') nextPitch -= 0.03;
    if (voiceStyle === 'bedtime') nextPitch -= 0.02;

    return this.clamp(nextPitch, 0.75, 1.3);
  }

  private getDialogueSpeaker(code: 'A' | 'B' | 'N'): DialogueSpeaker {
    return code === 'A' ? this.dialogue.speakerA : code === 'B' ? this.dialogue.speakerB : this.dialogue.narrator;
  }

  getDialogueSpeakerName(code: 'A' | 'B' | 'N'): string {
    return this.getDialogueSpeaker(code).name || (code === 'A' ? 'Speaker A' : code === 'B' ? 'Speaker B' : 'Narrator');
  }

  getVoiceLabel(id: string): string {
    return this.voiceStyles.find((item) => item.id === id)?.label ?? 'Voice Style';
  }

  countWords(text: string): number {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  }

  estimateDurationSec(text: string, speed = 1): number {
    const words = this.countWords(text);
    if (!words) return 0;
    const wordsPerMinute = 145 * Math.max(speed, 0.75);
    return Math.round((words / wordsPerMinute) * 60);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private createId(): string {
    return Math.random().toString(36).slice(2, 10);
  }
}
