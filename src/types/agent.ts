/**
 * 智能体类型定义
 */

export interface Agent {
  id: string;
  name: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentRequest {
  name: string;
  prompt: string;
}

export interface UpdateAgentRequest {
  id: string;
  name?: string;
  prompt?: string;
}

export interface AgentListResponse {
  agents: Agent[];
  total: number;
}
