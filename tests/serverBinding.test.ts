import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('starts the real owner API on loopback for reverse proxy access', () => {
  const output = execFileSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      `
  import {server} from './src/server/index.ts';
  await new Promise(resolve=>server.listening?resolve():server.once('listening',resolve));
  const address=server.address();
  const response=await fetch('http://127.0.0.1:'+address.port+'/api/session');
  console.log('BINDING_RESULT:'+JSON.stringify({address:address.address,status:response.status,body:await response.json()}));
  server.close();
 `,
    ],
    { env: { ...process.env, PORT: '0', NODE_ENV: 'test' }, encoding: 'utf8', timeout: 15000 },
  );
  const result = JSON.parse(output.split('BINDING_RESULT:')[1].trim());
  expect(result.address).toBe('127.0.0.1');
  expect(result.status).toBe(200);
  expect(result.body).toEqual({ ok: true, data: { authenticated: false } });
});
