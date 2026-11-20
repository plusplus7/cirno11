import { loadConfig } from '../src/server/config/env';
import { createContentStore } from '../src/server/content';
import { labRevision } from '../src/server/content/labRevision';
import type { LabTool } from '../src/shared/types';

type InternalTool = Extract<LabTool, { kind: 'internal' }>;

const firstProjects: InternalTool[] = [
  {
    id: 'travel-carriage',
    kind: 'internal',
    route: '/lab/carriage',
    name: '旅行车厢',
    description: '点开车厢里的书和相片，翻看沿途的记忆。',
    imageUrl: '/images/lab/lab-carriage-preview.webp',
    enabled: true,
  },
  {
    id: 'caeloris',
    kind: 'internal',
    route: '/lab/caeloris/',
    name: 'Caeloris',
    description: '沿着公开轨迹浏览地形、海拔与沿途星空。',
    imageUrl: '/images/lab/lab-caeloris-preview.webp',
    enabled: true,
  },
];
const radio: InternalTool = {
  id: 'reading-radio-project',
  kind: 'internal',
  route: '/lab/reading-radio',
  name: '沿途阅读电台',
  description: '选个主题，调出一段有文章和照片的阅读旅程。',
  imageUrl: '/images/lab/lab-radio-preview.webp',
  enabled: true,
};

const normalizeRoute = (route: string) => route.replace(/\/$/, '');
const store = createContentStore(loadConfig());
const tools = await store.listLabTools();
const missing = (entry: InternalTool) =>
  !tools.some(
    (tool) =>
      tool.kind === 'internal' && normalizeRoute(tool.route) === normalizeRoute(entry.route),
  );
const prefix = firstProjects.filter(missing);
const suffix = [radio].filter(missing);
const additions = [...prefix, ...suffix];
for (const entry of additions) {
  if (tools.some((tool) => tool.id === entry.id)) {
    throw new Error('Existing Lab ID conflicts with migration: ' + entry.id);
  }
}
const next = [...prefix, ...tools, ...suffix];
if (process.argv.includes('--apply') && additions.length)
  await store.saveLabTools(next, labRevision(tools));
console.log(JSON.stringify(next, null, 2));
