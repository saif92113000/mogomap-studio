import path from 'path';
import { startLanServer } from './server';

async function main() {
  const webDist = path.resolve(__dirname, '..', '..', 'web', 'dist');
  const port = parseInt(process.env.PORT ?? '5179', 10) || 5179;
  const handle = await startLanServer(webDist, port);

  console.log('\n======================================================');
  console.log('  MoGoMap Studio — LAN Wi-Fi Sync Server (ONLINE)');
  console.log('======================================================');
  console.log(`  Local Studio:             http://127.0.0.1:${handle.port}`);
  for (const url of handle.lanUrls) {
    console.log(`  iPhone 16 Pro Max Remote: ${url}`);
    console.log(`  MoGo 4 Laser (Google TV): ${url}/?mode=output`);
  }
  console.log('------------------------------------------------------');
  console.log('  1. Connect PC, iPhone & MoGo 4 Laser to same Wi-Fi');
  console.log('  2. Open the Output URL on MoGo 4 Laser browser');
  console.log('  3. Control & map live from iPhone 16 Pro Max!');
  console.log('  Press Ctrl+C to stop.\n');

  const stop = async () => {
    await handle.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
}

void main();
