import { data } from './siteData';
import type { PublicLabTool } from '../../shared/types';

export const enabledLabTools = data.labTools.filter((tool) => tool.enabled);

export function labToolHref(tool: PublicLabTool): string {
  if (tool.kind === 'external') return tool.url;
  if (tool.kind === 'internal') return tool.route;
  return `/lab/${encodeURIComponent(tool.id)}`;
}

export function labToolKindLabel(tool: PublicLabTool): string {
  if (tool.kind === 'external') return 'External';
  if (tool.kind === 'internal') return 'Internal';
  return 'Page';
}
