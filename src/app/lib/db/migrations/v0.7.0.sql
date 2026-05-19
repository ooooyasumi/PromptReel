-- 数据库迁移脚本: v0.7.0
-- 执行说明: 在生产环境数据库中执行此脚本以支持新版本功能

-- 1. 为 script_history 表添加 chat_messages 字段（如果不存在）
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'script_history' AND column_name = 'chat_messages'
  ) THEN
    ALTER TABLE script_history ADD COLUMN chat_messages TEXT NULL;
    RAISE NOTICE 'Added chat_messages column to script_history';
  END IF;
END $$;

-- 2. 创建 version_snapshots 表（如果不存在）
CREATE TABLE IF NOT EXISTS version_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  history_id UUID NOT NULL REFERENCES script_history(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  change_summary TEXT NOT NULL,
  word_count_diff INTEGER DEFAULT 0,
  scene_count_diff INTEGER DEFAULT 0,
  total_words INTEGER DEFAULT 0,
  total_scenes INTEGER DEFAULT 0,
  script JSONB NOT NULL,
  chat_messages JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  parent_id UUID REFERENCES version_snapshots(id) ON DELETE SET NULL,
  UNIQUE(history_id, version_number)
);

-- 3. 创建索引（如果不存在）
CREATE INDEX IF NOT EXISTS idx_version_snapshots_history_id ON version_snapshots(history_id);
CREATE INDEX IF NOT EXISTS idx_version_snapshots_version_number ON version_snapshots(history_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_version_snapshots_is_active ON version_snapshots(history_id, is_active);

-- 4. 为 script_history 表的 script 字段添加索引（如果不存在）
CREATE INDEX IF NOT EXISTS idx_script_history_script ON script_history USING gin(script jsonb_path_ops);

-- 迁移完成提示
DO $$ 
BEGIN
  RAISE NOTICE 'Migration v0.7.0 completed successfully!';
END $$;
