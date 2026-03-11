-- 创建历史记录表
CREATE TABLE IF NOT EXISTS script_history (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  theme VARCHAR(500) NOT NULL,
  script TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_script_history_updated_at ON script_history(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_script_history_theme ON script_history(theme);
