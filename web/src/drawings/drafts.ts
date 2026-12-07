//
// 未保存的草稿：存在浏览器的 localStorage 里，键是 draft:<图纸 id>。
// 编辑时有改动就写（防抖），保存到工控机成功就清；下次打开这张图纸时提示恢复。
// 草稿里存的就是信封（与要保存到工控机的内容相同），updatedAt 是写草稿的时间。
//
import { validateEnvelope, type DrawingEnvelope } from './envelope';

const PREFIX = 'draft:';

/** 写草稿。存储空间不够或浏览器禁用了本地存储时返回 false（调用方提示使用者） */
export function saveDraft(envelope: DrawingEnvelope): boolean {
  try {
    localStorage.setItem(PREFIX + envelope.id, JSON.stringify({ ...envelope, updatedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

/** 读草稿。没有、或内容已经坏了（不是合法的信封）返回 null */
export function loadDraft(id: string): DrawingEnvelope | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PREFIX + id);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const check = validateEnvelope(JSON.parse(raw));
    return check.envelope && check.envelope.id === id ? check.envelope : null;
  } catch {
    return null;
  }
}

export function hasDraft(id: string): boolean {
  return !!id && loadDraft(id) !== null;
}

/** 草稿的写入时间（给"恢复吗"的提示用） */
export function draftTime(id: string): Date | null {
  const at = loadDraft(id)?.updatedAt;
  return at && !Number.isNaN(Date.parse(at)) ? new Date(at) : null;
}

export function clearDraft(id: string): void {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    /* 本地存储不可用：本来也存不下 */
  }
}

/** 本机留有草稿的图纸 id */
export function listDrafts(): string[] {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
  } catch {
    return [];
  }
}
