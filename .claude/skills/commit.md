---
name: commit
description: 灵感卷轴项目的 Git 提交、版本号更新、Tag 打标与远程推送操作规范
metadata:
  type: project
---

# Commit Skill — 灵感卷轴 (Prompt Reel)

## 原则

1. **任何代码改动完成后，立即进行一次普通提交**。不需要等用户开口。
2. **只有用户明确说"推版本"/"打版本"/"发布版本"/"发版"+ 版本号时**，才执行版本号更新 + Tag。
3. **如果用户说"打 tag"/"推版本" 但没给版本号**，必须先 AskUserQuestion 确认版本号，不能自己编。
4. **推送**只有用户明确说"推送"/"push"时才执行。

---

## 1. 普通提交（每次改完代码后自觉执行）

当一次修改完成且 TypeScript 检查通过后：

```bash
git add <具体文件>
git commit -m "<中文提交信息>"
```

**提交信息规范**：中文，`<动词><范围>：<说明>`，例如：
- `修复 export 页面 ScrollArea 固定高度问题`
- `新增 @ 引用分镜输入框组件`
- `更新 DOCUMENT.md 移除 Coze 引用`

**注意事项**：
- 不要 `git add -A`，只 add 具体改动的文件
- 不要提交 `.env` 文件
- 不要用 `--no-verify`

---

## 2. 推版本（发版流程）

触发词：用户说"推版本"/"打版本"/"发布版本"/"发版" + 版本号（如 0.8.0）

### 2.1 确认版本号

如果用户没给版本号，先问：

```
AskUserQuestion: "要推哪个版本号？（遵循 Semantic Versioning）"
选项示例：["0.7.1 (修订号)", "0.8.0 (次版本号)", "1.0.0 (主版本号)"]
```

### 2.2 同步更新以下 4 个位置

#### A. `src/components/SettingsDialog.tsx`

找到显示版本号的位置（第 70 行附近的 `v0.x.x`），改为新版本号：

```tsx
<Button ...>
  v0.8.0  // ← 改为新版本号
  <ChevronRight ... />
</Button>
```

#### B. `src/components/VersionHistoryDialog.tsx`

在 `versions` 数组**最前面**插入新版本记录（第 21 行附近）：

```typescript
const versions = [
  {
    version: 'v0.8.0',        // 新版本号
    date: 'YYYY-MM-DD',       // 当前日期
    description: '版本简介',   // 一句话描述这个版本做了什么
    features: [
      '功能点 1',
      '功能点 2',
      // ...
    ],
  },
  // ... 旧版本记录保留
];
```

#### C. `CHANGELOG.md`

在文件顶部 `## [旧版本号]` 之前插入新条目：

```markdown
## [0.8.0] - YYYY-MM-DD

### Added
- 新增功能描述

### Changed
- 变更内容描述

### Fixed
- 修复问题描述

### Removed
- 移除功能描述（如有）
```

#### D. `README.md`

如果有版本徽章或版本号引用，更新为新版本号。

### 2.3 Git 提交 + Tag

```bash
git add src/components/SettingsDialog.tsx src/components/VersionHistoryDialog.tsx CHANGELOG.md README.md
git commit -m "发布 v0.8.0"
git tag v0.8.0
```

Tag 格式：`v` + 版本号，如 `v0.8.0`

---

## 3. 打 Tag（不带版本号）

触发词：用户说"打 tag"/"打标签" 但没给版本号

**必须确认**：使用 AskUserQuestion 询问版本号。不要自作主张。

确认后按 2.3 仅执行 tag（版本号应该已经在代码中更新过了）。

---

## 4. 推送

触发词：用户说"推送"/"push"/"推送到远程"

```bash
git push origin main
git push origin --tags   # 如果有新 tag
```

**当前状态**：远程仓库尚未配置。首次推送前需要：
```bash
git remote add origin <仓库地址>
```
如果还没配 remote，提醒用户先配置，不要自己编造地址。

---

## 版本号规则

遵循 [Semantic Versioning](https://semver.org/)：

| 类型 | 说明 | 示例 |
|------|------|------|
| 主版本号 (MAJOR) | 不兼容的 API 变更、架构重构 | 0.7.0 → 1.0.0 |
| 次版本号 (MINOR) | 向后兼容的功能新增 | 0.7.0 → 0.8.0 |
| 修订号 (PATCH) | 向后兼容的 bug 修复 | 0.7.0 → 0.7.1 |

---

## 快速参考

| 用户说 | 做什么 |
|--------|--------|
| （改完代码后） | 自觉 git add + git commit |
| "推版本 0.8.0" | 更新 4 个文件 + commit + tag v0.8.0 |
| "打 tag" | 问版本号 |
| "推送到远程" | git push origin main --tags（需先配 remote） |
