import { spawn } from 'node:child_process';

export async function runCommands(commands, { cwd = process.cwd(), env = process.env } = {}) {
  const results = [];
  for (const command of commands) {
    const row = await new Promise((resolve) => {
      const child = spawn(command.program, command.args, {
        cwd,
        env,
        stdio: 'inherit',
        shell: false,
      });
      child.once('error', (error) =>
        resolve({ ...command, status: 'unavailable', code: 2, error: error.message }),
      );
      child.once('exit', (code, signal) =>
        resolve({ ...command, status: code === 0 ? 'passed' : 'failed', code: code ?? 1, signal }),
      );
    });
    results.push(row);
    if (row.code !== 0) return { code: row.code, results };
  }
  return { code: 0, results };
}
