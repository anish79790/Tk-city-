import type { TimeOfDayPhase } from '../config/gameConfig';
import type { MusicThreatLayer, SfxName } from '../systems/audioEngine';

export type CutsceneId =
  | 'C1'
  | 'C2'
  | 'C3'
  | 'C3_2'
  | 'C3_3'
  | 'C3_4'
  | 'C3_5'
  | 'C3_6'
  | 'C4'
  | 'C5'
  | 'C6'
  | 'C6a'
  | 'C6b'
  | 'C6c'
  | 'E1'
  | 'E2'
  | 'E3';

export type EasingName = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'cut';

export type ActorAnimName =
  | 'idle'
  | 'walk'
  | 'look'
  | 'startled'
  | 'sit'
  | 'hand_torch'
  | 'ghost_hover'
  | 'ghost_head_snap'
  | 'ghost_reach'
  | 'ghost_vanish';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraKeyframe {
  t: number;
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
  ease?: EasingName;
  /** Optional spline segment group name; consecutive keys with same splineId use Catmull-Rom */
  splineId?: string;
}

export interface ActorKeyframe {
  t: number;
  pos: [number, number, number];
  yaw?: number;
  anim: ActorAnimName;
  visible?: boolean;
  /** Optional target to face automatically */
  faceAt?: [number, number, number];
}

export interface ActorTrack {
  id: 'player' | 'survivor' | 'train' | 'ghost_hostess' | 'ghost_crooner';
  keys: ActorKeyframe[];
}

export interface SubtitleCue {
  id: string;
  t: number;
  duration: number;
  speakerKey: 'player' | 'survivor' | 'announcement' | 'mascot' | 'narrator';
  speakerLabel: string;
  /** Speaker name hex color */
  speakerColor: string;
  text: string;
  /** If true, timeline pauses at end of line until tapped (or auto-advances after grace if false) */
  waitForTap?: boolean;
  innerVoice?: boolean;
  /** Optional pre-recorded realistic AI TTS audio file URL (skips synth talk blips) */
  voiceUrl?: string;
}

export interface AudioCue {
  t: number;
  sfx?: SfxName;
  /** Optional real pre-recorded SFX audio URL (e.g. train arrival, thriller sting) */
  sfxUrl?: string;
  volume?: number;
  musicLayer?: MusicThreatLayer | 'silence';
}

export interface FadeKey {
  t: number;
  alpha: number; // 0 = clear, 1 = solid
  color?: string;
}

export interface LightOverrideCue {
  t: number;
  phase: TimeOfDayPhase;
  /** Optional warm golden-hour -> blue-hour tint blend */
  exposure?: number;
  skyTop?: string;
  skyBottom?: string;
  fogColor?: string;
  sunIntensity?: number;
  sunColor?: string;
  ambientIntensity?: number;
}

export interface CameraShakeCue {
  t: number;
  duration: number;
  intensity: number;
}

export interface TitleCardCue {
  t: number;
  duration: number;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  playSound?: boolean;
}

export interface CutsceneEventCue {
  t: number;
  kind:
    | 'set_flag'
    | 'set_objective'
    | 'unlock_torch'
    | 'unlock_tutorials'
    | 'stage_prop'
    | 'creature_head_tilt'
    | 'torch_beam'
    | 'lamp_flicker';
  flag?: string;
  objective?: string;
  propName?: string;
  value?: number | boolean | string;
}

export interface CutsceneTimeline {
  id: CutsceneId;
  title: string;
  chapterTitle?: string;
  description: string;
  durationSec: number;
  scene: 'outdoor' | 'house1' | 'house3' | 'house4' | 'house5' | 'house6';
  letterbox: boolean;
  /** Stub cutscenes (C5/C6) have empty timelines and act as future chapter hooks */
  isStub?: boolean;
  /** Optional spawn/restoration pose applied to player after cutscene completes (non-gallery only) */
  endPlayerPose?: {
    x: number;
    y?: number;
    z: number;
    yaw: number;
    pitch?: number;
  };
  cameraKeys: CameraKeyframe[];
  actors: ActorTrack[];
  subtitles: SubtitleCue[];
  audioCues: AudioCue[];
  fades: FadeKey[];
  lightOverrides?: LightOverrideCue[];
  shakes?: CameraShakeCue[];
  titleCards?: TitleCardCue[];
  events?: CutsceneEventCue[];
  /** Optional copyright-free BGM audio URL played during cutscene (replaces synth pad) */
  bgmUrl?: string;
  bgmVolume?: number;
  /** Optional mid-cutscene BGM transition cue (e.g. calm/eerie -> horror suspense) */
  bgmSwitch?: { t: number; url: string; volume?: number };
}

export interface ActiveSubtitleView {
  id: string;
  speakerLabel: string;
  speakerColor: string;
  fullText: string;
  visibleText: string;
  doneTyping: boolean;
  innerVoice: boolean;
  canTapAdvance: boolean;
}

export interface ActiveTitleCardView {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  opacity01: number;
}

export interface CutsceneSnapshot {
  active: boolean;
  id: CutsceneId | null;
  title: string;
  timeSec: number;
  durationSec: number;
  paused: boolean;
  speed: 0.5 | 1 | 2;
  letterbox01: number;
  fade01: number;
  fadeColor: string;
  subtitle: ActiveSubtitleView | null;
  titleCard: ActiveTitleCardView | null;
  showCameraPath: boolean;
  galleryMode: boolean;
}
