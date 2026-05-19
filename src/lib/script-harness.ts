/**
 * ScriptCraft Harness - 脚本操作执行器
 * 
 * 采用类似 Claude Code 的增量修改理念：
 * - 不返回完整脚本，只返回操作指令
 * - 服务端维护完整状态
 * - 支持撤销/重做
 * - 支持 uuid 绝对标识符
 */

import { VideoScript, Scene, generateSceneUuid } from '@/types/video';

// ============================================================================
// 操作类型定义
// ============================================================================

export type OperationType = 
  | 'CREATE'      // 创建新脚本
  | 'MODIFY'      // 修改分镜字段
  | 'DELETE'       // 删除分镜
  | 'ADD'          // 新增分镜
  | 'MERGE'        // 合并分镜
  | 'SPLIT'        // 拆分分镜
  | 'REORDER'      // 重排分镜
  | 'BATCH';       // 批量操作

// 操作负载类型（支持 uuid 和 id）
export type OperationPayload =
  | { script: Partial<VideoScript> }
  | { id?: number; uuid?: string; field: string; value: any }
  | { id?: number; uuid?: string }
  | { afterId?: number; afterUuid?: string; scene: Partial<Scene> }
  | { fromId?: number; fromUuid?: string; toId?: number; toUuid?: string }
  | { id?: number; uuid?: string; count: number }
  | { fromId?: number; fromUuid?: string; toAfterId?: number; toAfterUuid?: string }
  | { operations: ScriptOperation[] };

// 操作定义
export interface ScriptOperation {
  type: OperationType;
  payload: OperationPayload;
}

// 操作结果
export interface OperationResult {
  success: boolean;
  operations: ScriptOperation[];           // 执行的操作
  changedScenes: number[];                // 变化的分镜ID
  addedScenes: number[];                   // 新增的分镜ID
  deletedScenes: number[];                // 删除的分镜ID
  summary: string;                         // 操作摘要
  script?: VideoScript;                    // 更新后的完整脚本（可选）
  validation?: ValidationResult;           // 验证结果
  error?: string;                          // 错误信息
}

// 验证结果
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  stats: {
    totalDuration: number;
    sceneCount: number;
    avgDuration: number;
  };
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
}

// 操作历史记录
export interface OperationRecord {
  id: string;
  timestamp: number;
  operations: ScriptOperation[];
  changedScenes: number[];
  summary: string;
  undone: boolean;  // 是否已撤销
}

// ============================================================================
// Script Harness 类
// ============================================================================

export class ScriptHarness {
  private script: VideoScript;
  private operationHistory: OperationRecord[] = [];
  private currentHistoryIndex: number = -1;

  constructor(initialScript?: VideoScript) {
    // 确保初始脚本有 uuid
    this.script = initialScript ? this.ensureUuids(initialScript) : this.createEmptyScript();
  }

  /**
   * 确保脚本中所有分镜都有 uuid
   */
  private ensureUuids(script: VideoScript): VideoScript {
    return {
      ...script,
      scenes: script.scenes.map(scene => ({
        ...scene,
        uuid: scene.uuid || generateSceneUuid(),
      })),
    };
  }

  /**
   * 创建空脚本
   */
  private createEmptyScript(): VideoScript {
    return {
      title: '',
      description: '',
      tags: [],
      theme: '',
      type: '短视频',
      category: '短视频',
      scenes: [],
      totalDuration: 0,
    };
  }

  /**
   * 获取当前脚本
   */
  getScript(): VideoScript {
    return { ...this.script, scenes: this.script.scenes.map(s => ({ ...s })) };
  }

  /**
   * 设置脚本
   */
  setScript(script: VideoScript): void {
    this.script = this.ensureUuids(script);
  }

  /**
   * 执行单个操作
   */
  execute(op: ScriptOperation): OperationResult {
    return this.executeAll([op]);
  }

  /**
   * 执行操作序列
   */
  executeAll(ops: ScriptOperation[]): OperationResult {
    const changedScenes: number[] = [];
    const addedScenes: number[] = [];
    const deletedScenes: number[] = [];
    const summaries: string[] = [];

    try {
      for (const op of ops) {
        // 验证操作格式
        if (!op.type) {
          throw new Error('操作缺少 type 字段');
        }
        if (!op.payload) {
          throw new Error(`操作 ${op.type} 缺少 payload 字段`);
        }

        const result = this.applyOperation(op);
        changedScenes.push(...result.changedScenes);
        addedScenes.push(...result.addedScenes);
        deletedScenes.push(...result.deletedScenes);
        summaries.push(result.summary);
      }

      // 验证结果
      const validation = this.validate();

      // 记录到历史
      this.recordOperation(ops, [...changedScenes, ...addedScenes, ...deletedScenes], summaries.join('; '));

      return {
        success: true,
        operations: ops,
        changedScenes: [...new Set(changedScenes)],
        addedScenes,
        deletedScenes,
        summary: summaries.join('; '),
        validation,
      };
    } catch (error: any) {
      return {
        success: false,
        operations: ops,
        changedScenes: [],
        addedScenes: [],
        deletedScenes: [],
        summary: '',
        error: error.message || '操作执行失败',
      };
    }
  }

  /**
   * 应用单个操作
   */
  private applyOperation(op: ScriptOperation): { 
    changedScenes: number[]; 
    addedScenes: number[]; 
    deletedScenes: number[];
    summary: string;
  } {
    switch (op.type) {
      case 'CREATE':
        return this.applyCreate(op.payload as { script: Partial<VideoScript> });
      case 'MODIFY':
        return this.applyModify(op.payload as { id?: number; uuid?: string; field: string; value: any });
      case 'DELETE':
        return this.applyDelete(op.payload as { id?: number; uuid?: string });
      case 'ADD':
        return this.applyAdd(op.payload as { afterId?: number; afterUuid?: string; scene: Partial<Scene> });
      case 'MERGE':
        return this.applyMerge(op.payload as { fromId?: number; fromUuid?: string; toId?: number; toUuid?: string });
      case 'SPLIT':
        return this.applySplit(op.payload as { id?: number; uuid?: string; count: number });
      case 'REORDER':
        return this.applyReorder(op.payload as { fromId?: number; fromUuid?: string; toAfterId?: number; toAfterUuid?: string });
      case 'BATCH':
        return this.applyBatch(op.payload as { operations: ScriptOperation[] });
      default:
        throw new Error(`未知操作类型: ${op.type}`);
    }
  }

  /**
   * CREATE - 创建新脚本
   */
  private applyCreate(payload: { script: Partial<VideoScript> }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    this.script = this.ensureUuids({
      ...this.createEmptyScript(),
      ...payload.script,
      scenes: payload.script.scenes || [],
    });
    this.reindexScenes();
    return {
      changedScenes: [],
      addedScenes: [],
      deletedScenes: [],
      summary: '创建新脚本',
    };
  }

  /**
   * MODIFY - 修改分镜字段
   * 支持 uuid 或 id（uuid 优先）
   */
  private applyModify(payload: { id?: number; uuid?: string; field: string; value: any }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    if (!payload.id && !payload.uuid) {
      throw new Error('MODIFY 操作缺少 id 或 uuid 字段');
    }
    if (!payload.field) {
      throw new Error('MODIFY 操作缺少 field 字段');
    }

    const scene = payload.uuid 
      ? this.findSceneByUuid(payload.uuid) 
      : this.findSceneById(payload.id!);
    
    if (!scene) {
      throw new Error(`分镜 ${payload.uuid || payload.id} 不存在`);
    }

    // 处理嵌套字段（如 scene.promptEn）
    const fieldPath = payload.field.split('.');
    if (fieldPath.length > 1) {
      let obj: any = scene;
      for (let i = 0; i < fieldPath.length - 1; i++) {
        obj = obj[fieldPath[i]];
      }
      obj[fieldPath[fieldPath.length - 1]] = payload.value;
    } else {
      (scene as any)[payload.field] = payload.value;
    }

    // 如果修改了 duration，重新计算总时长
    if (payload.field === 'duration') {
      this.script.totalDuration = this.script.scenes.reduce((sum, s) => sum + s.duration, 0);
    }

    return {
      changedScenes: [scene.id],
      addedScenes: [],
      deletedScenes: [],
      summary: `修改分镜 ${payload.uuid || scene.id} 的 ${payload.field}`,
    };
  }

  /**
   * DELETE - 删除分镜
   * 支持 uuid 或 id（uuid 优先）
   */
  private applyDelete(payload: { id?: number; uuid?: string }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    if (!payload.id && !payload.uuid) {
      throw new Error('DELETE 操作缺少 id 或 uuid 字段');
    }

    const index = payload.uuid 
      ? this.script.scenes.findIndex(s => s.uuid === payload.uuid)
      : this.script.scenes.findIndex(s => s.id === payload.id);
    
    if (index === -1) {
      throw new Error(`分镜 ${payload.uuid || payload.id} 不存在`);
    }

    const scene = this.script.scenes[index];
    const deletedId = scene.id;
    this.script.scenes.splice(index, 1);
    this.reindexScenes();
    this.script.totalDuration = this.script.scenes.reduce((sum, s) => sum + s.duration, 0);

    return {
      changedScenes: [],
      addedScenes: [],
      deletedScenes: [deletedId],
      summary: `删除分镜 ${payload.uuid || deletedId}`,
    };
  }

  /**
   * ADD - 新增分镜
   * 支持 afterUuid 或 afterId
   */
  private applyAdd(payload: { afterId?: number; afterUuid?: string; scene: Partial<Scene> }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    let afterIndex: number = -1;
    
    if (payload.afterUuid !== undefined) {
      afterIndex = this.script.scenes.findIndex(s => s.uuid === payload.afterUuid);
    } else if (payload.afterId !== undefined) {
      afterIndex = this.script.scenes.findIndex(s => s.id === payload.afterId);
    } else if (this.script.scenes.length > 0) {
      afterIndex = this.script.scenes.length - 1;
    }
    
    if (afterIndex === -1 && this.script.scenes.length > 0) {
      throw new Error('ADD 操作缺少 afterId 或 afterUuid 字段');
    }

    const newUuid = payload.scene?.uuid || generateSceneUuid();
    const newScene: Scene = {
      id: this.getNextSceneId(),
      uuid: newUuid,
      visualDescription: '',
      dialogue: '',
      promptEn: '',
      promptZh: '',
      duration: 5,
      ...payload.scene,
    };

    if (afterIndex === -1) {
      this.script.scenes.unshift(newScene);
    } else {
      this.script.scenes.splice(afterIndex + 1, 0, newScene);
    }

    this.reindexScenes();
    this.script.totalDuration = this.script.scenes.reduce((sum, s) => sum + s.duration, 0);

    return {
      changedScenes: [],
      addedScenes: [newScene.id],
      deletedScenes: [],
      summary: `在分镜 ${payload.afterUuid || payload.afterId} 后新增分镜 ${newUuid}`,
    };
  }

  /**
   * MERGE - 合并分镜
   * 支持 uuid 或 id
   */
  private applyMerge(payload: { fromId?: number; fromUuid?: string; toId?: number; toUuid?: string }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    const fromIndex = payload.fromUuid 
      ? this.script.scenes.findIndex(s => s.uuid === payload.fromUuid)
      : this.script.scenes.findIndex(s => s.id === payload.fromId);
    const toIndex = payload.toUuid
      ? this.script.scenes.findIndex(s => s.uuid === payload.toUuid)
      : this.script.scenes.findIndex(s => s.id === payload.toId);

    if (fromIndex === -1 || toIndex === -1) {
      throw new Error(`分镜不存在`);
    }

    const fromScene = this.script.scenes[fromIndex];
    const toScene = this.script.scenes[toIndex];

    // 合并到 toScene
    toScene.dialogue = toScene.dialogue 
      ? `${toScene.dialogue}\n${fromScene.dialogue}`
      : fromScene.dialogue;
    toScene.duration = toScene.duration + fromScene.duration;
    toScene.visualDescription = toScene.visualDescription 
      ? `${toScene.visualDescription}\n${fromScene.visualDescription}`
      : fromScene.visualDescription;
    toScene.promptEn = toScene.promptEn 
      ? `${toScene.promptEn}\n${fromScene.promptEn}`
      : fromScene.promptEn;
    toScene.promptZh = toScene.promptZh 
      ? `${toScene.promptZh}\n${fromScene.promptZh}`
      : fromScene.promptZh;

    // 删除 fromScene
    this.script.scenes.splice(fromIndex, 1);
    
    this.reindexScenes();
    this.script.totalDuration = this.script.scenes.reduce((sum, s) => sum + s.duration, 0);

    return {
      changedScenes: [toScene.id],
      addedScenes: [],
      deletedScenes: [fromScene.id],
      summary: `合并分镜 ${payload.fromUuid || payload.fromId} 到 ${payload.toUuid || payload.toId}`,
    };
  }

  /**
   * SPLIT - 拆分分镜
   * 支持 uuid 或 id
   */
  private applySplit(payload: { id?: number; uuid?: string; count: number }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    const index = payload.uuid 
      ? this.script.scenes.findIndex(s => s.uuid === payload.uuid)
      : this.script.scenes.findIndex(s => s.id === payload.id);
      
    if (index === -1) {
      throw new Error(`分镜 ${payload.uuid || payload.id} 不存在`);
    }

    const scene = this.script.scenes[index];
    const avgDuration = Math.floor(scene.duration / payload.count);
    const remainder = scene.duration % payload.count;

    const newScenes: Scene[] = [];

    for (let i = 0; i < payload.count; i++) {
      const newScene: Scene = {
        id: this.getNextSceneId() + i,
        uuid: generateSceneUuid(),
        visualDescription: scene.visualDescription,
        dialogue: i === 0 ? scene.dialogue : '',
        promptEn: scene.promptEn,
        promptZh: scene.promptZh,
        duration: i === payload.count - 1 ? avgDuration + remainder : avgDuration,
      };
      newScenes.push(newScene);
    }

    // 替换原分镜
    this.script.scenes.splice(index, 1, ...newScenes);
    this.reindexScenes();
    this.script.totalDuration = this.script.scenes.reduce((sum, s) => sum + s.duration, 0);

    return {
      changedScenes: newScenes.map(s => s.id),
      addedScenes: newScenes.map(s => s.id),
      deletedScenes: [scene.id],
      summary: `拆分分镜 ${payload.uuid || payload.id} 为 ${payload.count} 个`,
    };
  }

  /**
   * REORDER - 重排分镜
   * 支持 uuid 或 id
   */
  private applyReorder(payload: { fromId?: number; fromUuid?: string; toAfterId?: number; toAfterUuid?: string }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    const fromIndex = payload.fromUuid 
      ? this.script.scenes.findIndex(s => s.uuid === payload.fromUuid)
      : this.script.scenes.findIndex(s => s.id === payload.fromId);
    const toIndex = payload.toAfterUuid
      ? this.script.scenes.findIndex(s => s.uuid === payload.toAfterUuid)
      : this.script.scenes.findIndex(s => s.id === payload.toAfterId);

    if (fromIndex === -1 || toIndex === -1) {
      throw new Error(`分镜不存在`);
    }

    const [scene] = this.script.scenes.splice(fromIndex, 1);
    
    // 重新计算插入位置
    let insertIndex = payload.toAfterUuid
      ? this.script.scenes.findIndex(s => s.uuid === payload.toAfterUuid)
      : this.script.scenes.findIndex(s => s.id === payload.toAfterId);
      
    if (fromIndex < toIndex) {
      insertIndex--;
    }
    
    this.script.scenes.splice(insertIndex + 1, 0, scene);
    this.reindexScenes();

    return {
      changedScenes: [scene.id],
      addedScenes: [],
      deletedScenes: [],
      summary: `将分镜 ${payload.fromUuid || payload.fromId} 移动到 ${payload.toAfterUuid || payload.toAfterId} 之后`,
    };
  }

  /**
   * BATCH - 批量操作
   */
  private applyBatch(payload: { operations: ScriptOperation[] }): { changedScenes: number[]; addedScenes: number[]; deletedScenes: number[]; summary: string } {
    const allChanged: number[] = [];
    const allAdded: number[] = [];
    const allDeleted: number[] = [];
    const summaries: string[] = [];

    for (const op of payload.operations) {
      const result = this.applyOperation(op);
      allChanged.push(...result.changedScenes);
      allAdded.push(...result.addedScenes);
      allDeleted.push(...result.deletedScenes);
      summaries.push(result.summary);
    }

    return {
      changedScenes: [...new Set(allChanged)],
      addedScenes: allAdded,
      deletedScenes: allDeleted,
      summary: `批量操作: ${summaries.join('; ')}`,
    };
  }

  /**
   * 获取下一个可用的分镜ID
   */
  private getNextSceneId(): number {
    if (this.script.scenes.length === 0) return 1;
    return Math.max(...this.script.scenes.map(s => s.id)) + 1;
  }

  /**
   * 通过 uuid 查找分镜
   */
  findSceneByUuid(uuid: string): Scene | undefined {
    return this.script.scenes.find(s => s.uuid === uuid);
  }

  /**
   * 通过 id 查找分镜
   */
  findSceneById(id: number): Scene | undefined {
    return this.script.scenes.find(s => s.id === id);
  }

  /**
   * 重新索引分镜（保留 uuid）
   */
  private reindexScenes(): void {
    this.script.scenes.forEach((scene, index) => {
      scene.id = index + 1;
      scene.uuid = scene.uuid || generateSceneUuid();
    });
  }

  /**
   * 验证脚本
   */
  validate(): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (this.script.totalDuration <= 0) {
      warnings.push({ field: 'totalDuration', message: '脚本总时长为0' });
    }

    if (this.script.scenes.length === 0) {
      warnings.push({ field: 'scenes', message: '脚本没有分镜' });
    }

    for (const scene of this.script.scenes) {
      if (scene.duration <= 0) {
        errors.push({ field: `scene.${scene.id}.duration`, message: `分镜 ${scene.id} 时长无效` });
      }
      if (scene.duration > 60) {
        warnings.push({ field: `scene.${scene.id}.duration`, message: `分镜 ${scene.id} 时长超过60秒` });
      }
    }

    const emptyDialogueCount = this.script.scenes.filter(s => !s.dialogue).length;
    if (emptyDialogueCount > this.script.scenes.length / 2) {
      warnings.push({ field: 'dialogue', message: `有 ${emptyDialogueCount} 个分镜没有台词` });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      stats: {
        totalDuration: this.script.totalDuration,
        sceneCount: this.script.scenes.length,
        avgDuration: this.script.scenes.length > 0 
          ? Math.round(this.script.totalDuration / this.script.scenes.length)
          : 0,
      },
    };
  }

  /**
   * 记录操作到历史
   */
  private recordOperation(ops: ScriptOperation[], changedScenes: number[], summary: string): void {
    if (this.currentHistoryIndex < this.operationHistory.length - 1) {
      this.operationHistory = this.operationHistory.slice(0, this.currentHistoryIndex + 1);
    }

    const record: OperationRecord = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      operations: ops,
      changedScenes,
      summary,
      undone: false,
    };

    this.operationHistory.push(record);
    this.currentHistoryIndex = this.operationHistory.length - 1;
  }

  /**
   * 撤销
   */
  undo(): OperationResult | null {
    if (this.currentHistoryIndex < 0) {
      return null;
    }

    const record = this.operationHistory[this.currentHistoryIndex];
    record.undone = true;
    this.currentHistoryIndex--;

    const reverseOps = this.getReverseOperations(record.operations);
    return this.executeAll(reverseOps);
  }

  /**
   * 重做
   */
  redo(): OperationResult | null {
    if (this.currentHistoryIndex >= this.operationHistory.length - 1) {
      return null;
    }

    this.currentHistoryIndex++;
    const record = this.operationHistory[this.currentHistoryIndex];
    record.undone = false;

    return this.executeAll(record.operations);
  }

  /**
   * 获取反向操作
   */
  private getReverseOperations(ops: ScriptOperation[]): ScriptOperation[] {
    return ops.map(op => {
      switch (op.type) {
        case 'ADD':
          return { type: 'DELETE' as const, payload: { uuid: (op.payload as any).scene?.uuid } };
        case 'DELETE':
          return { type: 'ADD' as const, payload: op.payload };
        default:
          return op;
      }
    });
  }

  /**
   * 获取操作历史
   */
  getHistory(): OperationRecord[] {
    return [...this.operationHistory];
  }
}

// ============================================================================
// 工具函数
// ============================================================================

/**
 * 创建 MODIFY 操作（支持 uuid）
 */
export function createModifyOp(identifier: number | string, field: string, value: any): ScriptOperation {
  if (typeof identifier === 'string') {
    return { type: 'MODIFY', payload: { uuid: identifier, field, value } };
  }
  return { type: 'MODIFY', payload: { id: identifier, field, value } };
}

/**
 * 创建 DELETE 操作（支持 uuid）
 */
export function createDeleteOp(identifier: number | string): ScriptOperation {
  if (typeof identifier === 'string') {
    return { type: 'DELETE', payload: { uuid: identifier } };
  }
  return { type: 'DELETE', payload: { id: identifier } };
}

/**
 * 创建 ADD 操作（支持 uuid）
 */
export function createAddOp(afterIdentifier: number | string | null, scene: Partial<Scene>): ScriptOperation {
  if (afterIdentifier === null) {
    return { type: 'ADD', payload: { scene } };
  }
  if (typeof afterIdentifier === 'string') {
    return { type: 'ADD', payload: { afterUuid: afterIdentifier, scene } };
  }
  return { type: 'ADD', payload: { afterId: afterIdentifier, scene } };
}

/**
 * 创建 MERGE 操作（支持 uuid）
 */
export function createMergeOp(fromIdentifier: number | string, toIdentifier: number | string): ScriptOperation {
  if (typeof fromIdentifier === 'string' && typeof toIdentifier === 'string') {
    return { type: 'MERGE', payload: { fromUuid: fromIdentifier, toUuid: toIdentifier } };
  }
  if (typeof fromIdentifier === 'string') {
    return { type: 'MERGE', payload: { fromUuid: fromIdentifier, toId: toIdentifier as number } };
  }
  if (typeof toIdentifier === 'string') {
    return { type: 'MERGE', payload: { fromId: fromIdentifier, toUuid: toIdentifier } };
  }
  return { type: 'MERGE', payload: { fromId: fromIdentifier, toId: toIdentifier } };
}

/**
 * 规范化操作格式（兼容旧格式）
 */
export function normalizeOperation(op: any): ScriptOperation | null {
  if (!op || !op.type) return null;

  const { type, ...rest } = op;
  const payload = { ...rest };

  switch (type) {
    case 'MODIFY':
      // 旧格式：{ id, field, value } -> 新格式：{ uuid?, id?, field, value }
      return { type, payload };
    case 'DELETE':
      return { type, payload };
    case 'ADD':
      return { type, payload };
    case 'MERGE':
      return { type, payload };
    case 'SPLIT':
      return { type, payload };
    case 'REORDER':
      return { type, payload };
    default:
      return { type, payload };
  }
}

/**
 * 批量规范化操作
 */
export function normalizeOperations(ops: any[]): ScriptOperation[] {
  return ops.map(normalizeOperation).filter((op): op is ScriptOperation => op !== null);
}
