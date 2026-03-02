export interface Scene {
  id: number;
  visualDescription: string;
  dialogue: string;
  promptEn: string;
  promptZh: string;
  duration: number;
}

export interface VideoScript {
  title: string;
  description: string;
  tags: string[];
  theme: string;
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
