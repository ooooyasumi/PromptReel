-- 创建历史记录表
CREATE TABLE IF NOT EXISTS script_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(500) NOT NULL,
  theme VARCHAR(500) NOT NULL,
  script JSONB NOT NULL,
  chat_messages TEXT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建版本快照表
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

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_script_history_updated_at ON script_history(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_script_history_theme ON script_history(theme);
CREATE INDEX IF NOT EXISTS idx_version_snapshots_history_id ON version_snapshots(history_id);
CREATE INDEX IF NOT EXISTS idx_version_snapshots_version_number ON version_snapshots(history_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_version_snapshots_is_active ON version_snapshots(history_id, is_active);
