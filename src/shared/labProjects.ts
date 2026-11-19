import type { PublicLabTool } from './types';

const dedicatedRoutes = new Set(['/lab/carriage', '/lab/caeloris', '/lab/reading-radio']);

export function isDedicatedLabProject(tool: PublicLabTool): boolean {
  return tool.kind === 'internal' && dedicatedRoutes.has(tool.route.replace(/\/$/, ''));
}
