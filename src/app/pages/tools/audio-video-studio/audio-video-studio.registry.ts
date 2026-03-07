// =========================================================
// FILE: src/app/pages/tools/audio-video-studio/audio-video-studio.registry.ts
// =========================================================

export type AvCategory = "video" | "audio" | "creator";

export type AvTool = {
  slug: string;
  title: string;
  desc: string;
  icon: string;        // emoji (keeps it lightweight)
  category: AvCategory;
  route: string;
  badges?: string[];   // e.g. ["Pro", "New"]
};

export const AUDIO_VIDEO_TOOLS: AvTool[] = [
  {
    slug: "extract-audio",
    title: "Video → Audio Extract",
    desc: "Extract MP3/AAC/M4A/WAV/OGG from MP4/MOV/WebM.",
    icon: "🎧",
    category: "video",
    route: "/tools/audio-video-studio/extract-audio",
    badges: ["Daily"]
  },
  {
    slug: "trim-video",
    title: "Trim / Split Video",
    desc: "Cut start/end, split into parts, remove middle section.",
    icon: "✂️",
    category: "video",
    route: "/tools/audio-video-studio/trim-video",
    badges: ["Daily"]
  },
  {
    slug: "trim-audio",
    title: "Trim / Split Audio",
    desc: "Trim, fade in/out, basic silence removal.",
    icon: "🪄",
    category: "audio",
    route: "/tools/audio-video-studio/trim-audio",
    badges: ["Daily"]
  },
  {
    slug: "convert-video",
    title: "Convert Video",
    desc: "MP4/WebM/MOV (where possible) + social presets.",
    icon: "🎞️",
    category: "video",
    route: "/tools/audio-video-studio/convert-video",
    badges: ["Pro"]
  },
  {
    slug: "convert-audio",
    title: "Convert Audio",
    desc: "MP3/WAV/AAC/M4A/OGG + bitrate + mono/stereo.",
    icon: "🎚️",
    category: "audio",
    route: "/tools/audio-video-studio/convert-audio",
    badges: ["Pro"]
  },
  {
    slug: "resize-aspect",
    title: "Resize + Aspect (Social)",
    desc: "9:16 / 1:1 / 16:9 / 4:5 + blur/solid background + safe margins.",
    icon: "📐",
    category: "creator",
    route: "/tools/audio-video-studio/resize-aspect",
    badges: ["Creator"]
  },
  {
    slug: "audio-boost",
    title: "Audio Booster",
    desc: "Boost + limiter, normalize, light noise reduction + voice clarity.",
    icon: "🔊",
    category: "audio",
    route: "/tools/audio-video-studio/audio-boost",
    badges: ["Creator"]
  },
  {
    slug: "add-music",
    title: "Add Music to Video",
    desc: "Mix music with original audio, trim, set start offset.",
    icon: "🎵",
    category: "creator",
    route: "/tools/audio-video-studio/add-music"
  },
  {
    slug: "replace-audio",
    title: "Replace / Remove Audio",
    desc: "Replace audio track or mute video.",
    icon: "🔇",
    category: "video",
    route: "/tools/audio-video-studio/replace-audio"
  },
  {
    slug: "merge",
    title: "Merge",
    desc: "Merge videos or audios into a single export.",
    icon: "🧩",
    category: "creator",
    route: "/tools/audio-video-studio/merge"
  },
  {
    slug: "speed",
    title: "Speed Tools",
    desc: "0.5×–2× speed + keep pitch (audio).",
    icon: "⏩",
    category: "creator",
    route: "/tools/audio-video-studio/speed"
  },
  {
    slug: "gif-maker",
    title: "GIF Maker",
    desc: "Video → GIF (FPS, quality, size, trim).",
    icon: "🖼️",
    category: "video",
    route: "/tools/audio-video-studio/gif-maker"
  },
  {
    slug: "captions",
    title: "Captions Workflow",
    desc: "Import SRT/VTT, burn captions, export subtitles.",
    icon: "💬",
    category: "creator",
    route: "/tools/audio-video-studio/captions",
    badges: ["Beta"]
  },
  {
    slug: "thumbnail",
    title: "Thumbnail Maker",
    desc: "Pick a frame and export PNG/JPG.",
    icon: "📸",
    category: "video",
    route: "/tools/audio-video-studio/thumbnail"
  },
  {
    slug: "metadata-cleaner",
    title: "Metadata Cleaner",
    desc: "Remove metadata (where possible) + privacy check.",
    icon: "🧼",
    category: "creator",
    route: "/tools/audio-video-studio/metadata-cleaner",
    badges: ["Privacy"]
  }
];