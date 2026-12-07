/**
 * WasteWise Unified Runner
 * Spawns both the Express backend API and the Next.js frontend concurrently.
 * Handles process lifecycle and graceful shutdown on SIGINT/SIGTERM.
 * 
 * Usage:
 *   npm start        -> Runs both in production mode
 *   npm run dev      -> Runs both in development mode
 *   node run.js      -> Direct node execution
 */

const { spawn } = require('child_process');
const path = require('path');

const isDev = process.argv.includes('--dev');
const rootDir = __dirname;
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

console.log('\n' + '='.repeat(60));
console.log(`   WasteWise Unified Platform Launcher [${isDev ? 'DEVELOPMENT' : 'PRODUCTION'}]`);
console.log('='.repeat(60));
console.log('  â€¢ Backend API  : http://localhost:5000');
console.log('  â€¢ Frontend UI  : http://localhost:3000');
console.log('  â€¢ Press Ctrl+C : Graceful shutdown both processes');
console.log('='.repeat(60) + '\n');

// Launch Backend Process
const serverProc = spawn(npmCmd, [isDev ? 'run dev' : 'start'], {
  cwd: path.join(rootDir, 'server'),
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PORT: process.env.PORT || '5000' },
});

// Launch Frontend Process
const clientProc = spawn(npmCmd, [isDev ? 'run dev' : 'start'], {
  cwd: path.join(rootDir, 'client'),
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PORT: '3000' },
});

// Graceful process exit
const shutdown = () => {
  console.log('\n[WasteWise] Stopping all services...');
  if (serverProc && !serverProc.killed) {
    if (isWin) {
      spawn('taskkill', ['/pid', serverProc.pid, '/f', '/t'], { stdio: 'ignore' });
    } else {
      serverProc.kill('SIGTERM');
    }
  }
  if (clientProc && !clientProc.killed) {
    if (isWin) {
      spawn('taskkill', ['/pid', clientProc.pid, '/f', '/t'], { stdio: 'ignore' });
    } else {
      clientProc.kill('SIGTERM');
    }
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
