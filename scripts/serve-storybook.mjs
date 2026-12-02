import { serveStatic } from './lib/loopback-static.mjs';

const [directory = 'output/storybook/static', port = '6006'] = process.argv.slice(2);
const server = await serveStatic(directory, Number(port));
console.log(`Storybook preview: ${server.origin}/`);
