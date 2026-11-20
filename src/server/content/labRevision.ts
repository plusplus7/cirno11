import { createHash } from 'node:crypto';
import type { LabTool } from '../../shared/types';
import { normalizeLabTools } from '../../shared/types';
import { ContentStoreError } from './store';

export function labRevision(tools: LabTool[]): string {
  return createHash('sha256').update(JSON.stringify(normalizeLabTools(tools))).digest('hex');
}

export function checkLabRevision(tools: LabTool[], expectedRevision: string): void {
  if (labRevision(tools) !== expectedRevision) {
    throw new ContentStoreError('杂物间目录已更新，请重新读取后再保存。', 'CONTENT_CONFLICT');
  }
}
