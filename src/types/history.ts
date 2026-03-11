import { VideoScript } from './video';
import { ChatMessage } from './video';

export interface HistoryRecord {
  id: string;
  title: string;
  theme: string;
  script: VideoScript;
  chatMessages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface SaveHistoryRequest {
  title: string;
  theme: string;
  script: VideoScript;
  chatMessages?: ChatMessage[];
}

export interface UpdateHistoryRequest {
  id: string;
  title?: string;
  script?: VideoScript;
  chatMessages?: ChatMessage[];
}

export interface HistoryListResponse {
  records: HistoryRecord[];
}

export interface HistorySingleResponse {
  record: HistoryRecord;
}

export interface HistoryErrorResponse {
  error: string;
}
