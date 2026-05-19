export interface Scene {
  id: number;           // 顺序号（会随增删变化）
  uuid: string;         // 绝对唯一标识符（永不改变）
  visualDescription: string;
  dialogue: string;
  promptEn: string;
  promptZh: string;
  duration: number;
}

// 生成唯一 ID
export function generateSceneUuid(): string {
  return 's_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

// 为脚本中的分镜生成 uuid（向前兼容）
export function ensureSceneUuids(script: VideoScript): VideoScript {
  return {
    ...script,
    scenes: script.scenes.map(scene => ({
      ...scene,
      uuid: scene.uuid || generateSceneUuid(),
    })),
  };
}

export interface VideoScript {
  title: string;
  description: string;
  tags: string[];
  theme: string;
  type?: string; // 内容类型：短视频、微电影、Vlog、采访等
  category: string;
  scenes: Scene[];
  totalDuration: number;
}

export interface GenerateScriptRequest {
  theme: string;
  style?: string;
  customRequirements?: string;
}

export interface GenerateVideoRequest {
  promptZh: string;
  promptEn: string;
  duration?: number;
}

export interface GenerateVideoResponse {
  videoUrl: string | null;
  status: string;
  error?: string;
}

export interface GeneratedVideo {
  sceneId: number;
  videoUrl: string | null;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  error?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  currentScript?: VideoScript;
  sceneContext?: {
    sceneId: number;
    currentPrompt?: string;
    currentDialogue?: string;
  };
  mode?: 'normal' | 'suggest-themes';
  suggestions?: Array<{
    theme: string;
    style?: string;
    requirements?: string;
  }>;
}
