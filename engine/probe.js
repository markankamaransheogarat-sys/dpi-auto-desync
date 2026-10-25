const net = require('net');
const tls = require('tls');
const { STRATEGIES, DesyncEngine } = require('./desync');

const TEST_TARGETS = [
  { name: 'Discord API', host: 'discord.com', port: 443 },
  { name: 'YouTube CDN (googlevideo)', host: 'rr1---sn-4g5edn6e.googlevideo.com', port: 443 },
  { name: 'Instagram', host: 'www.instagram.com', port: 443 },
  { name: 'Rutracker (HTTP/HTTPS)', host: 'rutracker.org', port: 443 }
];

class AutoProber {
  constructor(timeoutMs = 4000) {
    this.timeoutMs = timeoutMs;
  }

  /**
   * Tests a specific strategy against a host by sending fragmented TLS ClientHello
   */
  async testStrategyOnTarget(strategy, target) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const socket = new net.Socket();
      socket.setTimeout(this.timeoutMs);

      let resolved = false;
      const finish = (success, reason = '') => {
        if (resolved) return;
        resolved = true;
        const latency = Date.now() - startTime;
        socket.destroy();
        resolve({
          strategyId: strategy.id,
          target: target.name,
          host: target.host,
          success,
          latencyMs: latency,
          reason
        });
      };

      socket.on('timeout', () => finish(false, 'ETIMEDOUT (Blocked by TSPU)'));
      socket.on('error', (err) => finish(false, err.code || err.message));

      socket.connect(target.port, target.host, () => {
        // Build a genuine TLS 1.2 ClientHello targeting this SNI
        const clientHello = this.buildRawClientHello(target.host);
        const engine = new DesyncEngine(strategy.id);
        const chunks = engine.transformPayload(clientHello);

        // Send transformed fragments
        for (const chunk of chunks) {
          socket.write(chunk.data);
        }

        // Wait for ServerHello response
        socket.once('data', (data) => {
          // Check if server replied with ServerHello (0x16 0x03)
          if (data && data.length > 0 && data[0] === 0x16) {
            finish(true, 'ServerHello Received');
          } else {
            finish(false, 'Unexpected packet');
          }
        });
      });
    });
  }

  /**
   * Probes all strategies against all blocked targets and returns the best performing strategy
   */
  async runAutoCalibration(onProgress = null) {
    const results = [];
    const scores = {};

    for (const strat of STRATEGIES) {
      scores[strat.id] = { strategy: strat, passCount: 0, totalLatency: 0 };
    }

    for (const strat of STRATEGIES) {
      for (const target of TEST_TARGETS) {
        if (onProgress) onProgress({ status: 'testing', strategy: strat.name, target: target.name });
        try {
          const res = await this.testStrategyOnTarget(strat, target);
          results.push(res);
          if (res.success) {
            scores[strat.id].passCount += 1;
            scores[strat.id].totalLatency += res.latencyMs;
          }
        } catch (e) {
          results.push({ strategyId: strat.id, target: target.name, success: false, reason: e.message });
        }
      }
    }

    // Rank strategies: Highest pass count, lowest average latency
    const ranked = Object.values(scores).sort((a, b) => {
      if (b.passCount !== a.passCount) return b.passCount - a.passCount;
      const avgA = a.passCount > 0 ? a.totalLatency / a.passCount : 99999;
      const avgB = b.passCount > 0 ? b.totalLatency / b.passCount : 99999;
      return avgA - avgB;
    });

    const winningStrategy = ranked[0]?.passCount > 0 ? ranked[0].strategy : STRATEGIES[0];

    return {
      winner: winningStrategy,
      rankings: ranked,
      details: results
    };
  }

  buildRawClientHello(sniHost) {
    const sniBytes = Buffer.from(sniHost, 'ascii');
    const sniExtLen = sniBytes.length + 5;
    const extensionsLen = sniExtLen + 4; // ext type + len

    const payload = Buffer.alloc(100 + sniBytes.length);
    let offset = 0;

    // TLS Record Header (Handshake, TLS 1.0/1.2, length)
    payload.writeUInt8(0x16, offset++); // ContentType: Handshake
    payload.writeUInt16BE(0x0301, offset); offset += 2; // Legacy Version TLS 1.0
    const recordLenOffset = offset; offset += 2; // reserve for record len

    // Handshake Header
    const handshakeStart = offset;
    payload.writeUInt8(0x01, offset++); // Type: ClientHello
    const handshakeLenOffset = offset; offset += 3; // reserve for handshake len

    payload.writeUInt16BE(0x0303, offset); offset += 2; // Client Version TLS 1.2
    // 32 bytes Random
    for (let i = 0; i < 32; i++) payload.writeUInt8(Math.floor(Math.random() * 256), offset++);
    
    // Session ID length 0
    payload.writeUInt8(0x00, offset++);

    // Cipher suites (TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256, etc.)
    payload.writeUInt16BE(4, offset); offset += 2; // length 4
    payload.writeUInt16BE(0xc02f, offset); offset += 2;
    payload.writeUInt16BE(0x009c, offset); offset += 2;

    // Compression methods (null)
    payload.writeUInt8(1, offset++);
    payload.writeUInt8(0, offset++);

    // Extensions length
    payload.writeUInt16BE(extensionsLen, offset); offset += 2;

    // SNI Extension
    payload.writeUInt16BE(0x0000, offset); offset += 2; // Ext: Server Name
    payload.writeUInt16BE(sniExtLen, offset); offset += 2; // Ext len
    payload.writeUInt16BE(sniBytes.length + 3, offset); offset += 2; // Server name list len
    payload.writeUInt8(0x00, offset++); // Name type: host_name
    payload.writeUInt16BE(sniBytes.length, offset); offset += 2;
    sniBytes.copy(payload, offset); offset += sniBytes.length;

    // Fill in lengths
    const handshakeLen = offset - handshakeStart - 4;
    payload.writeUInt8((handshakeLen >> 16) & 0xff, handshakeLenOffset);
    payload.writeUInt16BE(handshakeLen & 0xffff, handshakeLenOffset + 1);

    const recordLen = offset - recordLenOffset - 2;
    payload.writeUInt16BE(recordLen, recordLenOffset);

    return payload.subarray(0, offset);
  }
}

module.exports = {
  AutoProber,
  TEST_TARGETS
};
