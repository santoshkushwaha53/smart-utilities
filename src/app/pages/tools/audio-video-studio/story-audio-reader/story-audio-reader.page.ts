import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

type ReadingMode = 'story' | 'article' | 'bedtime' | 'kids' | 'focus';
type ReaderState = 'idle' | 'reading' | 'paused' | 'completed';
type CalibrationState = 'idle' | 'requesting' | 'listening' | 'processing' | 'done' | 'error' | 'unsupported';

interface ModePreset {
  id: ReadingMode;
  label: string;
  icon: string;
  desc: string;
  rate: number;
  pitch: number;
  volume: number;
  pauseMs: number;
}

interface LangOption {
  code: string;
  label: string;
  nativeLabel: string;
  icon: string;
  rateDefault: number;
  pitchDefault: number;
  samplePrompt: string;
}

interface VoiceProfile {
  lang: string;
  rate: number;
  pitch: number;
  voiceUri: string;
  voiceName: string;
}

interface DemoStory {
  label: string;
  lang: string;
  text: string;
}

@Component({
  selector: 'app-story-audio-reader',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './story-audio-reader.page.html',
  styleUrls: ['./story-audio-reader.page.scss'],
})
export class StoryAudioReaderPage implements OnInit, OnDestroy {
  readonly pageTitle = 'Story Audio Reader';
  readonly pageSubtitle =
    'Listen to any story, article, or script in your browser. Speak a sample so the reader calibrates to your language and voice.';

  // ── Reader state ──────────────────────────────────────────────────────────
  text = '';
  allVoices: SpeechSynthesisVoice[] = [];
  voices: SpeechSynthesisVoice[] = [];
  selectedVoiceUri = '';
  rate = 0.92;
  pitch = 1.0;
  volume = 1.0;
  mode: ReadingMode = 'story';
  readerState: ReaderState = 'idle';
  currentParagraphIndex = 0;
  statusText = 'Ready to read. Speak a sample to calibrate, then paste your text.';
  speechSupported = false;
  highlightActive = true;
  elapsedSeconds = 0;
  paragraphs: string[] = [];
  detectedTextLang = '';

  // ── Language & calibration ────────────────────────────────────────────────
  selectedLang = 'en-US';
  calibrationState: CalibrationState = 'idle';
  calibrationStatus = '';
  sampleTranscript = '';
  voiceProfile: VoiceProfile | null = null;

  private recognitionInstance: any = null;
  private sampleStartTime = 0;
  private elapsedTimer: ReturnType<typeof setInterval> | null = null;
  private startTimestamp = 0;
  private readingActive = false;

  /**
   * Session counter — incremented on every play/stop/skip/restart.
   * Every async callback captures its session at creation time and
   * exits early if the session has since changed, preventing stale
   * callbacks from driving a ghost reading chain.
   */
  private sessionId = 0;

  // ── Language options ──────────────────────────────────────────────────────
  readonly langOptions: LangOption[] = [
    {
      code: 'en-US',
      label: 'English (US)',
      nativeLabel: 'English',
      icon: '🇺🇸',
      rateDefault: 0.95,
      pitchDefault: 1.0,
      samplePrompt: 'Say a few sentences in English.',
    },
    {
      code: 'en-IN',
      label: 'English (Indian)',
      nativeLabel: 'English India',
      icon: '🇮🇳',
      rateDefault: 0.92,
      pitchDefault: 1.02,
      samplePrompt: 'Say a few sentences in Indian English.',
    },
    {
      code: 'hi-IN',
      label: 'Hindi',
      nativeLabel: 'हिन्दी',
      icon: '🇮🇳',
      rateDefault: 0.9,
      pitchDefault: 1.05,
      samplePrompt: 'कुछ वाक्य बोलें — कहानी हिन्दी में पढ़ी जाएगी।',
    },
  ];

  // ── Mode presets ──────────────────────────────────────────────────────────
  readonly modes: ModePreset[] = [
    {
      id: 'story',
      label: 'Story',
      icon: '📖',
      desc: 'Warm, comfortable pacing for stories',
      rate: 0.92,
      pitch: 1.0,
      volume: 1.0,
      pauseMs: 620,
    },
    {
      id: 'article',
      label: 'Article',
      icon: '📰',
      desc: 'Clear pacing for news and essays',
      rate: 0.98,
      pitch: 1.0,
      volume: 1.0,
      pauseMs: 400,
    },
    {
      id: 'bedtime',
      label: 'Bedtime',
      icon: '🌙',
      desc: 'Slow, soothing delivery for relaxed listening',
      rate: 0.8,
      pitch: 0.94,
      volume: 0.9,
      pauseMs: 980,
    },
    {
      id: 'kids',
      label: 'Kids',
      icon: '🧸',
      desc: 'Friendly and clear for younger audiences',
      rate: 0.86,
      pitch: 1.08,
      volume: 1.0,
      pauseMs: 740,
    },
    {
      id: 'focus',
      label: 'Focus',
      icon: '🎯',
      desc: 'Efficient steady pace for study sessions',
      rate: 1.05,
      pitch: 1.0,
      volume: 1.0,
      pauseMs: 300,
    },
  ];

  // ── Demo stories ──────────────────────────────────────────────────────────
  readonly demoStories: DemoStory[] = [
    {
      label: 'Bedtime Story',
      lang: 'en-US',
      text: `The little lantern flickered in the window as the moon rose over the quiet town.

Mila wrapped herself in her blanket and looked up at the stars. Each one seemed to whisper something only she could understand.

She said softly to herself: I wonder if the stars have names.

Her cat Buttons curled up beside her and purred. It was the kind of answer that needed no words.

One by one the lights in the town went out. And one by one the worries of the day drifted away like leaves on a slow and gentle river.

Sleep came easily that night.`,
    },
    {
      label: 'Fantasy',
      lang: 'en-US',
      text: `At the edge of the silver forest where the old oak trees grew so tall their branches touched the clouds a hidden door appeared.

It had not been there yesterday or the day before. But now it stood solid and real carved with symbols no one in the village could read.

Rena stepped closer. The symbols seemed to glow faintly as if they recognized her.

She reached out her hand. The door swung open without a sound.

Beyond it lay a world she had only ever seen in dreams. A sky with two moons. A river that flowed uphill. And a city that floated silently above the hills like a cloud made of stone and light.

She took one long breath. Then she stepped through.`,
    },
    {
      label: 'हिन्दी कहानी',
      lang: 'hi-IN',
      text: `एक बार की बात है एक छोटे से गाँव में एक बच्चा रहता था जिसका नाम अर्जुन था।

अर्जुन बहुत जिज्ञासु था। वह हर चीज़ के बारे में जानना चाहता था। आसमान के तारे। नदी का बहाव। और पेड़ों की सरसराहट।

एक दिन वह जंगल के पास टहल रहा था तभी उसने एक बूढ़े बरगद के पेड़ के नीचे एक छोटी सी चिड़िया देखी।

चिड़िया ने धीरे से कहा कि वह अपना रास्ता भूल गई है।

अर्जुन ने मुस्कुराते हुए कहा कि कोई बात नहीं और वह ज़रूर मदद करेगा।

और उस दिन से अर्जुन और वह छोटी चिड़िया अच्छे दोस्त बन गए।`,
    },
    {
      label: 'भारतीय कहावत',
      lang: 'hi-IN',
      text: `बुद्धिमान लोग कहते हैं कि जो पेड़ फल देता है वही झुकता है।

हमारे जीवन में भी यही सत्य है। जो व्यक्ति जितना अधिक ज्ञानी होता है वह उतना ही विनम्र होता है।

एक नदी जब चुपचाप बहती है तो वह गहरी होती है। और जो शोर मचाकर बहती है वह उथली होती है।

इसलिए अपने जीवन में विनम्रता रखो। दूसरों की मदद करो। और हमेशा सीखते रहो।

क्योंकि सीखने की कोई उम्र नहीं होती और ज्ञान का कोई अंत नहीं होता।`,
    },
  ];

  readonly speedOptions = [0.75, 0.9, 1.0, 1.15, 1.3];

  readonly useCases = [
    { icon: '🌙', title: 'Bedtime stories', desc: 'Calm, steady narration for children or relaxed listening.' },
    { icon: '📰', title: 'Article reading', desc: 'Listen to long articles without eye strain.' },
    { icon: '📚', title: 'Study reading', desc: 'Hear your notes aloud to improve memory retention.' },
    { icon: '🎤', title: 'Pronunciation practice', desc: 'Hear how words sound in any supported language.' },
    { icon: '🇮🇳', title: 'Hindi & Indian English', desc: 'Read stories and articles in Hindi or Indian English.' },
    { icon: '♿', title: 'Accessibility', desc: 'Convert any text to audio using your device\'s built-in voices.' },
  ];

  readonly faqs = [
    {
      q: 'Can I use this offline?',
      a: 'If your browser and device have built-in voices installed locally, reading can work offline. Some browsers require an internet connection to load their speech voices. Install offline voices via your device settings for best offline support.',
    },
    {
      q: 'Does it upload my text anywhere?',
      a: 'No. Everything happens in your browser. Your text and voice sample are never sent to any server.',
    },
    {
      q: 'Why did the reader calibrate to my voice?',
      a: 'When you speak a sample, the reader detects your language from your speech, estimates your natural speaking pace, and selects the most appropriate voice and reading rate for a more natural experience.',
    },
    {
      q: 'Are Hindi voices available on my device?',
      a: 'Hindi voices are pre-installed on most Android devices and many iOS/macOS systems. On Windows, install the Hindi speech language pack from Settings. If no Hindi voice is found, the reader falls back to the best available voice.',
    },
    {
      q: 'Why do voices sound different on each device?',
      a: 'Voice quality depends entirely on your operating system and browser. macOS and Android typically offer the clearest natural voices. The Speak a Sample feature helps pick the best available voice for your device.',
    },
    {
      q: 'Can I export the audio?',
      a: 'Not directly. The Web Speech API does not allow capturing or downloading the audio stream. To record it, use a screen recorder or system audio capture tool alongside this reader.',
    },
  ];

  constructor(private cdr: ChangeDetectorRef) {}

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.speechSupported =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      'SpeechSynthesisUtterance' in window;

    if (this.speechSupported) {
      this.loadAllVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        this.loadAllVoices();
        this.cdr.detectChanges();
      };
      this.loadPrefs();
    }
  }

  ngOnDestroy(): void {
    this.abortCalibration();
    this.stopCompletely();
  }

  // ── Computed getters ──────────────────────────────────────────────────────

  get wordCount(): number { return this.countWords(this.text); }
  get charCount(): number { return this.text.trim().length; }

  get estimatedReadMinutes(): number {
    if (!this.wordCount) return 0;
    const wpm = 130 * Math.max(this.rate, 0.7);
    return Math.ceil(this.wordCount / wpm);
  }

  get totalParagraphs(): number { return this.paragraphs.length; }

  get progressPercent(): number {
    if (!this.totalParagraphs) return 0;
    return Math.min(Math.round((this.currentParagraphIndex / this.totalParagraphs) * 100), 100);
  }

  get selectedVoice(): SpeechSynthesisVoice | null {
    return this.allVoices.find((v) => v.voiceURI === this.selectedVoiceUri) ?? null;
  }

  get isReading(): boolean { return this.readerState === 'reading'; }
  get isPaused(): boolean { return this.readerState === 'paused'; }
  get isIdle(): boolean { return this.readerState === 'idle'; }
  get isCompleted(): boolean { return this.readerState === 'completed'; }

  get elapsedFormatted(): string {
    const m = Math.floor(this.elapsedSeconds / 60);
    const s = this.elapsedSeconds % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  }

  get currentModePreset(): ModePreset {
    return this.modes.find((m) => m.id === this.mode) ?? this.modes[0];
  }

  get recognitionAvailable(): boolean {
    return (
      typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
    );
  }

  get isCalibrating(): boolean {
    return this.calibrationState === 'listening' || this.calibrationState === 'requesting';
  }

  get currentLangOption(): LangOption {
    return this.langOptions.find((l) => l.code === this.selectedLang) ?? this.langOptions[0];
  }

  // ── Language ──────────────────────────────────────────────────────────────

  selectLang(code: string): void {
    this.selectedLang = code;
    this.abortCalibration();
    this.rebuildVoicesForLang(code);
    const preset = this.langOptions.find((l) => l.code === code);
    if (preset) {
      this.rate = preset.rateDefault;
      this.pitch = preset.pitchDefault;
    }
    const best = this.pickBestVoice();
    if (best) this.selectedVoiceUri = best.voiceURI;
    if (this.isReading || this.isPaused) {
      this.stopCompletely();
      this.setStatus('Language changed. Press Play to start reading again.');
    }
    this.savePrefs();
    this.cdr.detectChanges();
  }

  // ── Voice calibration ─────────────────────────────────────────────────────

  startVoiceSample(): void {
    if (!this.recognitionAvailable) {
      this.calibrationState = 'unsupported';
      this.calibrationStatus =
        'Speech recognition is not available in your browser. Try Chrome or Edge. You can still select your language manually.';
      this.cdr.detectChanges();
      return;
    }

    const Constructor =
      (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

    try {
      this.recognitionInstance = new Constructor();
      this.recognitionInstance.continuous = false;
      this.recognitionInstance.interimResults = false;
      this.recognitionInstance.maxAlternatives = 1;
      // hi-IN handles code-switching well — returns Devanagari for Hindi,
      // Latin for English, letting us detect language from script.
      this.recognitionInstance.lang = 'hi-IN';

      this.calibrationState = 'requesting';
      this.calibrationStatus = 'Allow microphone access when prompted…';
      this.sampleTranscript = '';
      this.sampleStartTime = Date.now();
      this.cdr.detectChanges();

      this.recognitionInstance.onstart = () => {
        this.calibrationState = 'listening';
        this.calibrationStatus = 'Listening… speak naturally in your language.';
        this.sampleStartTime = Date.now();
        this.cdr.detectChanges();
      };

      this.recognitionInstance.onresult = (event: any) => {
        const transcript = (event.results[0][0].transcript as string) ?? '';
        const durationSec = (Date.now() - this.sampleStartTime) / 1000;
        this.sampleTranscript = transcript;
        this.calibrationState = 'processing';
        this.calibrationStatus = 'Analysing your speech…';
        this.cdr.detectChanges();
        setTimeout(() => this.applyCalibrationResult(transcript, durationSec), 400);
      };

      this.recognitionInstance.onerror = (event: any) => {
        const code = event.error ?? 'unknown';
        if (code === 'not-allowed' || code === 'permission-denied') {
          this.calibrationStatus = 'Microphone access denied. Allow it in browser settings and try again.';
        } else if (code === 'no-speech') {
          this.calibrationStatus = 'No speech detected. Please speak louder or closer to the microphone.';
        } else {
          this.calibrationStatus = `Recognition error (${code}). Please try again.`;
        }
        this.calibrationState = 'error';
        this.cdr.detectChanges();
      };

      this.recognitionInstance.onend = () => {
        if (this.calibrationState === 'listening') {
          this.calibrationState = 'error';
          this.calibrationStatus = 'Recording ended without detecting speech. Please try again.';
          this.cdr.detectChanges();
        }
      };

      this.recognitionInstance.start();
    } catch {
      this.calibrationState = 'error';
      this.calibrationStatus = 'Could not start speech recognition. Please try again.';
      this.cdr.detectChanges();
    }
  }

  stopVoiceSample(): void {
    if (this.recognitionInstance) {
      try { this.recognitionInstance.stop(); } catch { /* ignore */ }
    }
    if (this.calibrationState === 'listening' || this.calibrationState === 'requesting') {
      this.calibrationState = 'idle';
      this.calibrationStatus = '';
    }
    this.cdr.detectChanges();
  }

  resetCalibration(): void {
    this.abortCalibration();
    this.calibrationState = 'idle';
    this.calibrationStatus = '';
    this.sampleTranscript = '';
    this.voiceProfile = null;
    this.cdr.detectChanges();
  }

  // ── Playback controls ─────────────────────────────────────────────────────

  setMode(modeId: ReadingMode): void {
    this.mode = modeId;
    const preset = this.modes.find((m) => m.id === modeId);
    if (preset) {
      this.rate = preset.rate;
      this.pitch = preset.pitch;
      this.volume = preset.volume;
    }
    if (this.isReading || this.isPaused) {
      this.stopCompletely();
      this.setStatus('Mode changed. Press Play to start reading again.');
    }
    this.savePrefs();
  }

  play(): void {
    if (!this.speechSupported) {
      this.setStatus('Speech synthesis is not available in your browser.');
      return;
    }
    if (!this.text.trim()) {
      this.setStatus('Please add some text before pressing Play.');
      return;
    }

    this.rebuildParagraphs();

    if (!this.paragraphs.length) {
      this.setStatus('No readable text found. Check that your text is not empty.');
      return;
    }

    window.speechSynthesis.cancel();
    this.sessionId++;
    this.readingActive = true;
    this.readerState = 'reading';
    this.startElapsedTimer();
    this.readFromParagraph(this.currentParagraphIndex);
  }

  pause(): void {
    if (!this.speechSupported || !this.isReading) return;
    window.speechSynthesis.pause();
    this.readerState = 'paused';
    this.readingActive = false;
    this.stopElapsedTimer();
    this.setStatus(`Paused at paragraph ${this.currentParagraphIndex + 1} of ${this.totalParagraphs}.`);
  }

  resume(): void {
    if (!this.speechSupported || !this.isPaused) return;
    window.speechSynthesis.resume();
    this.readerState = 'reading';
    this.readingActive = true;
    this.startElapsedTimer();
    this.setStatus(`Resuming paragraph ${this.currentParagraphIndex + 1} of ${this.totalParagraphs}.`);
  }

  stop(): void {
    this.stopCompletely();
    this.setStatus('Stopped. Press Play to start from the beginning.');
  }

  restart(): void {
    this.stopCompletely();
    this.currentParagraphIndex = 0;
    this.play();
  }

  skipNext(): void {
    this.rebuildParagraphs();
    if (!this.paragraphs.length) return;
    const next = this.currentParagraphIndex + 1;
    if (next >= this.paragraphs.length) { this.setStatus('Already at the last paragraph.'); return; }

    window.speechSynthesis.cancel();
    this.sessionId++;
    this.currentParagraphIndex = next;

    if (this.isReading || this.readerState === 'reading') {
      this.readerState = 'reading';
      this.readingActive = true;
      this.readFromParagraph(this.currentParagraphIndex);
    } else {
      this.setStatus(`Moved to paragraph ${this.currentParagraphIndex + 1} of ${this.totalParagraphs}. Press Play to read.`);
    }
  }

  skipPrev(): void {
    this.rebuildParagraphs();
    if (!this.paragraphs.length) return;
    const prev = this.currentParagraphIndex - 1;
    if (prev < 0) { this.setStatus('Already at the first paragraph.'); return; }

    window.speechSynthesis.cancel();
    this.sessionId++;
    this.currentParagraphIndex = prev;

    if (this.isReading || this.readerState === 'reading') {
      this.readerState = 'reading';
      this.readingActive = true;
      this.readFromParagraph(this.currentParagraphIndex);
    } else {
      this.setStatus(`Moved to paragraph ${this.currentParagraphIndex + 1} of ${this.totalParagraphs}. Press Play to read.`);
    }
  }

  readParagraphAt(index: number): void {
    if (!this.speechSupported) return;
    this.rebuildParagraphs();
    if (index < 0 || index >= this.paragraphs.length) return;

    window.speechSynthesis.cancel();
    this.sessionId++;
    this.currentParagraphIndex = index;
    this.readingActive = true;
    this.readerState = 'reading';
    this.startElapsedTimer();
    this.readFromParagraph(index);
  }

  clearText(): void {
    this.stopCompletely();
    this.text = '';
    this.paragraphs = [];
    this.currentParagraphIndex = 0;
    this.detectedTextLang = '';
    this.setStatus('Text cleared. Paste a new story or article to begin.');
  }

  loadDemo(demo: DemoStory): void {
    this.stopCompletely();
    this.text = demo.text;
    this.currentParagraphIndex = 0;
    this.detectedTextLang = demo.lang;
    this.rebuildParagraphs();
    if (demo.lang !== this.selectedLang) {
      this.selectLang(demo.lang);
    }
    this.setStatus(`Loaded: "${demo.label}". Press Play to start reading.`);
  }

  selectBestVoice(): void {
    const best = this.pickBestVoice();
    if (best) {
      this.selectedVoiceUri = best.voiceURI;
      this.savePrefs();
      this.setStatus(`Voice set to: ${best.name}`);
    } else {
      this.setStatus('No voices loaded yet. Try refreshing the page.');
    }
  }

  onTextChange(): void {
    if (this.isReading || this.isPaused) {
      this.stopCompletely();
      this.setStatus('Text edited. Press Play to start reading the updated text.');
    }
    this.rebuildParagraphs();
    this.detectAndSuggestLang();
  }

  onVoiceSettingChange(): void {
    if (this.isReading || this.isPaused) {
      this.stopCompletely();
      this.setStatus('Settings changed. Press Play to restart with the new settings.');
    }
    this.savePrefs();
  }

  setSpeedQuick(speed: number): void {
    this.rate = speed;
    this.onVoiceSettingChange();
  }

  switchToDetectedLang(): void { this.selectLang(this.detectedTextLang); }

  trackByIndex(index: number): number { return index; }

  formatRate(value: number): string { return value.toFixed(2) + '×'; }

  getLangLabel(code: string): string {
    return this.langOptions.find((l) => l.code === code)?.label ?? code;
  }

  // ── Private: calibration ──────────────────────────────────────────────────

  private applyCalibrationResult(transcript: string, durationSec: number): void {
    const detectedLang = this.detectLangFromTranscript(transcript);
    const words = this.countWords(transcript);

    let calibratedRate = this.currentLangOption.rateDefault;
    if (durationSec > 1 && words > 2) {
      const wpm = (words / durationSec) * 60;
      calibratedRate = Math.max(0.72, Math.min(1.35, wpm / 148));
    }

    if (detectedLang !== this.selectedLang) {
      this.selectLang(detectedLang);
    }

    this.rate = parseFloat(calibratedRate.toFixed(2));
    this.pitch = this.langOptions.find((l) => l.code === detectedLang)?.pitchDefault ?? 1.0;

    const best = this.pickBestVoice();
    const voiceUri = best?.voiceURI ?? '';
    const voiceName = best?.name ?? 'Default voice';
    if (best) this.selectedVoiceUri = voiceUri;

    this.voiceProfile = { lang: detectedLang, rate: this.rate, pitch: this.pitch, voiceUri, voiceName };
    this.calibrationState = 'done';
    const langLabel = this.langOptions.find((l) => l.code === detectedLang)?.label ?? detectedLang;
    this.calibrationStatus = `Detected: ${langLabel} • Rate: ${this.formatRate(this.rate)} • Voice: ${voiceName}`;
    this.savePrefs();
    this.cdr.detectChanges();
  }

  private detectLangFromTranscript(transcript: string): string {
    if (!transcript.trim()) return this.selectedLang;
    const text = transcript.trim();
    const devanagari = (text.match(/[\u0900-\u097F]/g) ?? []).length;
    const total = text.replace(/\s/g, '').length;
    if (total > 0 && devanagari / total > 0.2) return 'hi-IN';
    const indianPattern =
      /\b(hai|hain|ho|nahin|nahi|aur|kya|yeh|woh|mera|tera|apna|accha|theek|bahut|ek|do|teen|char|paanch|matlab|aap|tum|main|hum)\b/i;
    if (indianPattern.test(text)) return 'en-IN';
    return 'en-US';
  }

  // ── Private: reading engine ───────────────────────────────────────────────

  private rebuildParagraphs(): void {
    this.paragraphs = this.text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }

  /**
   * Reads from a given paragraph index, chaining to the next on completion.
   * Captures `sessionId` at call time — any callback that sees a different
   * session will silently return, preventing ghost chains.
   */
  private readFromParagraph(startIndex: number): void {
    const mySession = this.sessionId;

    if (!this.readingActive || startIndex >= this.paragraphs.length) {
      if (this.readingActive && this.sessionId === mySession) this.onReadingComplete();
      return;
    }

    this.currentParagraphIndex = startIndex;
    this.setStatus(`Reading paragraph ${startIndex + 1} of ${this.totalParagraphs}.`);

    const chunks = this.splitIntoNaturalChunks(this.paragraphs[startIndex]);

    this.speakChunks(chunks, 0, mySession, () => {
      if (this.sessionId !== mySession || !this.readingActive) return;
      setTimeout(() => {
        if (this.sessionId !== mySession || !this.readingActive) return;
        this.readFromParagraph(startIndex + 1);
      }, this.currentModePreset.pauseMs);
    });
  }

  /**
   * Speaks one chunk, advances to the next on `onend`.
   *
   * Safety features:
   * - Session guard: stale callbacks from previous play/skip sessions exit early.
   * - Timeout safety: if `onend` never fires (known Chrome/Edge bug with some
   *   voices), the reader auto-advances after a generous per-word deadline.
   */
  private speakChunks(chunks: string[], index: number, session: number, onDone: () => void): void {
    if (this.sessionId !== session || !this.readingActive) return;
    if (index >= chunks.length) { onDone(); return; }

    // Sanitize removes all verbalisable punctuation BEFORE passing to TTS
    const raw = chunks[index];
    const clean = this.sanitizeForSpeech(raw);
    if (!clean) { this.speakChunks(chunks, index + 1, session, onDone); return; }

    const utterance = this.buildUtterance(clean);

    // Safety timeout: generous 1.5 s per word (slowest speed factor).
    // If onend never fires, we cancel and advance.
    const words = this.countWords(clean);
    const timeoutMs = Math.max(7000, (words * 1500) / Math.max(this.rate, 0.6));
    const safetyId = setTimeout(() => {
      if (this.sessionId !== session || !this.readingActive || this.isPaused) return;
      window.speechSynthesis.cancel();
      // Brief pause so cancel() fires onerror on the dead utterance before we advance
      setTimeout(() => {
        if (this.sessionId === session && this.readingActive) {
          this.speakChunks(chunks, index + 1, session, onDone);
        }
      }, 80);
    }, timeoutMs);

    utterance.onend = () => {
      clearTimeout(safetyId);
      if (this.sessionId !== session || !this.readingActive) return;
      this.speakChunks(chunks, index + 1, session, onDone);
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      clearTimeout(safetyId);
      // 'interrupted' and 'canceled' are raised by speechSynthesis.cancel() —
      // these are not real errors; just exit gracefully.
      if (event.error === 'interrupted' || event.error === 'canceled') return;
      if (this.sessionId === session && this.readingActive) {
        this.speakChunks(chunks, index + 1, session, onDone);
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  private buildUtterance(cleanText: string): SpeechSynthesisUtterance {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = Math.min(Math.max(this.rate, 0.6), 1.6);
    utterance.pitch = Math.min(Math.max(this.pitch, 0.7), 1.4);
    utterance.volume = Math.min(Math.max(this.volume, 0), 1);

    const voice = this.selectedVoice ?? this.pickBestVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = this.selectedLang;
    }

    return utterance;
  }

  /**
   * Strips ALL punctuation that some voices verbalize as words.
   *
   * Why each replacement:
   * - Commas        → space: TTS was literally saying "comma". Space creates a
   *                   natural micro-pause without the word.
   * - ? and ! (end) → period: ending a chunk with ? causes some voices to say
   *                   "question mark". A period gives consistent sentence-end prosody.
   * - ? and ! (mid) → space: shouldn't happen after splitting, but handles edge cases.
   * - ; and :       → space (period would sound unnatural mid-clause).
   * - Em/en dashes  → space (same reason).
   * - Ellipsis      → period (single sentence-end pause).
   * - Quotes        → removed (some voices say "quote" or "apostrophe").
   * - Brackets      → space (can confuse TTS parsers).
   */
  private sanitizeForSpeech(text: string): string {
    return text
      .replace(/,/g, ' ')                 // comma → space (no more "comma")
      .replace(/[;:]/g, ' ')              // semicolon/colon → space
      .replace(/[—–]/g, ' ')              // em/en dash → space
      .replace(/\.{2,}/g, '. ')           // ellipsis → single period
      .replace(/[?!]+\s*$/g, '. ')        // terminal ? or ! → period (consistent sentence end)
      .replace(/[?!]/g, ' ')              // any remaining ? or ! in middle → space
      .replace(/["""'''`„‚]/g, '')        // remove all quote variants
      .replace(/[()[\]{}]/g, ' ')         // brackets → space
      .replace(/\s+/g, ' ')               // normalise whitespace
      .trim();
  }

  /**
   * Splits a paragraph into small natural chunks for the TTS engine.
   *
   * Strategy:
   * 1. Split on sentence-ending punctuation: . ! ? ; and ।  (Devanagari danda)
   * 2. For EVERY sentence that has commas, split further at comma boundaries.
   *    This removes commas from the spoken text entirely (via sanitizeForSpeech),
   *    while still creating the natural breathing pauses the commas represent.
   * 3. Re-merge trailing 1-word stubs back onto the previous clause so the TTS
   *    does not stutter on single-word utterances.
   */
  private splitIntoNaturalChunks(text: string): string[] {
    const chunks: string[] = [];

    // ── Step 1: sentence split — includes Devanagari danda ──────────────────
    // The [\u0964] is the Devanagari danda (।) used as sentence-end in Hindi.
    const sentenceRe = /[^.!?;।]+[.!?;।]+\s*/g;
    const sentenceMatches = text.match(sentenceRe);
    const sentences = sentenceMatches && sentenceMatches.length > 0
      ? sentenceMatches
      : [text];

    for (const sentence of sentences) {
      const trimmed = sentence.trim();
      if (!trimmed) continue;

      // ── Step 2: always split on commas ────────────────────────────────────
      // We no longer restrict this to long sentences. Every comma is a potential
      // "comma verbalization" hazard. Splitting removes them from all chunks.
      if (trimmed.includes(',')) {
        const clauses = trimmed.split(/,\s*/);
        const merged: string[] = [];
        let current = '';

        for (const clause of clauses) {
          const clauseWords = this.countWords(clause.trim());
          if (current && clauseWords <= 1) {
            // Merge 1-word stubs with the previous clause (use space, NOT comma)
            current += ' ' + clause.trim();
          } else {
            if (current) merged.push(current);
            current = clause.trim();
          }
        }
        if (current) merged.push(current);

        chunks.push(...merged.filter((c) => c.length > 0));
      } else {
        chunks.push(trimmed);
      }
    }

    return chunks.filter((c) => c.trim().length > 0);
  }

  // ── Private: voice loading ────────────────────────────────────────────────

  private loadAllVoices(): void {
    if (!this.speechSupported) return;
    this.allVoices = window.speechSynthesis.getVoices();
    this.rebuildVoicesForLang(this.selectedLang);
    if (this.voices.length && !this.selectedVoiceUri) {
      const best = this.pickBestVoice();
      if (best) this.selectedVoiceUri = best.voiceURI;
    }
  }

  private rebuildVoicesForLang(lang: string): void {
    if (lang === 'hi-IN') {
      this.voices = this.allVoices.filter((v) => v.lang.toLowerCase().startsWith('hi'));
      if (!this.voices.length) {
        // Graceful fallback: use English voices if no Hindi pack installed
        this.voices = this.allVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));
      }
    } else if (lang === 'en-IN') {
      const enIn = this.allVoices.filter((v) => v.lang.toLowerCase() === 'en-in');
      this.voices = enIn.length > 0
        ? enIn
        : this.allVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    } else {
      this.voices = this.allVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    }
  }

  private pickBestVoice(): SpeechSynthesisVoice | null {
    if (!this.voices.length) return null;

    if (this.selectedLang === 'hi-IN') {
      const preferred = ['google hindi', 'hindi india', 'lekha', 'hindi', 'kalpana'];
      for (const name of preferred) {
        const v = this.voices.find((x) => x.name.toLowerCase().includes(name));
        if (v) return v;
      }
      return this.voices[0];
    }

    if (this.selectedLang === 'en-IN') {
      const preferred = ['ravi', 'veena', 'priya', 'google indian', 'en-in'];
      for (const name of preferred) {
        const v = this.voices.find(
          (x) => x.name.toLowerCase().includes(name) || x.lang.toLowerCase() === 'en-in',
        );
        if (v) return v;
      }
    }

    // English — prefer high-quality natural voices in priority order
    const preferred = [
      'samantha', 'daniel', 'karen', 'moira', 'tessa', 'fiona',
      'zira', 'david',
      'google us english', 'google uk english female', 'google uk english male',
      'aria', 'guy', 'jenny', 'natasha',
    ];
    for (const name of preferred) {
      const v = this.voices.find((x) => x.name.toLowerCase().includes(name));
      if (v) return v;
    }

    const local = this.voices.find((v) => v.localService);
    return local ?? this.voices[0] ?? null;
  }

  // ── Private: helpers ──────────────────────────────────────────────────────

  private detectAndSuggestLang(): void {
    if (!this.text.trim()) { this.detectedTextLang = ''; return; }
    const devanagari = (this.text.match(/[\u0900-\u097F]/g) ?? []).length;
    const total = this.text.replace(/\s/g, '').length;
    this.detectedTextLang = total > 0 && devanagari / total > 0.25 ? 'hi-IN' : '';
  }

  private stopCompletely(): void {
    this.sessionId++;           // Invalidate ALL pending callbacks immediately
    this.readingActive = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.readerState = 'idle';
    this.stopElapsedTimer();
    this.elapsedSeconds = 0;
    this.currentParagraphIndex = 0;
  }

  private abortCalibration(): void {
    if (this.recognitionInstance) {
      try { this.recognitionInstance.abort(); } catch { /* ignore */ }
      this.recognitionInstance = null;
    }
  }

  private onReadingComplete(): void {
    this.readingActive = false;
    this.readerState = 'completed';
    this.stopElapsedTimer();
    this.currentParagraphIndex = this.paragraphs.length;
    this.setStatus('Finished reading. Press Restart to read again.');
  }

  private startElapsedTimer(): void {
    this.stopElapsedTimer();
    this.startTimestamp = Date.now() - this.elapsedSeconds * 1000;
    this.elapsedTimer = setInterval(() => {
      this.elapsedSeconds = Math.floor((Date.now() - this.startTimestamp) / 1000);
      this.cdr.detectChanges();
    }, 1000);
  }

  private stopElapsedTimer(): void {
    if (this.elapsedTimer !== null) {
      clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
    }
  }

  private setStatus(msg: string): void {
    this.statusText = msg;
    this.cdr.detectChanges();
  }

  private countWords(text: string): number {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  }

  private loadPrefs(): void {
    try {
      const raw = localStorage.getItem('sar_prefs_v2');
      if (!raw) return;
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (typeof p['lang'] === 'string') this.selectedLang = p['lang'];
      if (typeof p['voiceUri'] === 'string') this.selectedVoiceUri = p['voiceUri'];
      if (typeof p['rate'] === 'number') this.rate = p['rate'];
      if (typeof p['pitch'] === 'number') this.pitch = p['pitch'];
      if (typeof p['volume'] === 'number') this.volume = p['volume'];
      if (typeof p['mode'] === 'string') this.mode = p['mode'] as ReadingMode;
      if (typeof p['highlight'] === 'boolean') this.highlightActive = p['highlight'];
      if (p['profile'] && typeof p['profile'] === 'object') {
        this.voiceProfile = p['profile'] as VoiceProfile;
        if (this.voiceProfile) this.calibrationState = 'done';
      }
    } catch { /* ignore */ }
  }

  private savePrefs(): void {
    try {
      localStorage.setItem(
        'sar_prefs_v2',
        JSON.stringify({
          lang: this.selectedLang,
          voiceUri: this.selectedVoiceUri,
          rate: this.rate,
          pitch: this.pitch,
          volume: this.volume,
          mode: this.mode,
          highlight: this.highlightActive,
          profile: this.voiceProfile,
        }),
      );
    } catch { /* ignore */ }
  }
}
