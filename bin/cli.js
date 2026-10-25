#!/usr/bin/env node

const { engine, proxy, prober } = require('../engine');

const args = process.argv.slice(2);

console.log('====================================================');
console.log('   🛡️  DPI-Auto-Desync CLI | TSPU Evasion Engine    ');
console.log('====================================================');

if (args.includes('--probe') || args.includes('-p')) {
  console.log('[*] Running automated TSPU provider calibration...');
  prober.runAutoCalibration((info) => {
    console.log(`[+] Testing ${info.strategy} -> ${info.target}...`);
  }).then((res) => {
    console.log('\n[✓] Calibration complete!');
    console.log(`[★] Recommended Strategy: ${res.winner.name}`);
    console.log('\nRankings:');
    res.rankings.forEach((r, idx) => {
      console.log(`  ${idx + 1}. ${r.strategy.name} - Passes: ${r.passCount}/4`);
    });
    process.exit(0);
  }).catch((err) => {
    console.error('Calibration error:', err);
    process.exit(1);
  });
} else {
  // Start server
  require('../engine/index');
}
