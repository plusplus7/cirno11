import type { PublicLabTool } from '../../shared/types';

export function labToolHref(tool: PublicLabTool): string {
  if (tool.kind === 'external') return tool.url;
  if (tool.kind === 'internal') return tool.route;
  return `/lab/${encodeURIComponent(tool.id)}`;
}

export function findLabPage(tools: PublicLabTool[], id: string | undefined) {
  return tools.find(
    (tool): tool is Extract<PublicLabTool, { kind: 'page' }> =>
      tool.enabled && tool.kind === 'page' && tool.id === id,
  );
}
