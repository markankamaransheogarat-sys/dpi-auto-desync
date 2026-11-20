/**
 * DPI & TSPU Evasion Strategies Matrix
 * Defines fragmentation, fake SNI injection, and desync offsets.
 */

const STRATEGIES = [
  {
    id: 'split-sni-2',
    name: 'SNI Split (2-byte chunk)',
    description: 'Splits TLS ClientHello across 2 bytes right after the record header to fool TSPU reassembly.',
    splitOffset: 2,
    fakePacket: false,
    disorder: false,
  },
  {
    id: 'split-sni-midsni',
    name: 'Mid-SNI Host Split',
    description: 'Fragments TCP stream directly inside the server_name TLS extension (position ~50).',
    splitOffset: 48,
    fakePacket: false,
    disorder: false,
  },
  {
    id: 'fake-sni-hoplimit',
    name: 'Fake SNI with Low TTL / Hop-Limit',
    description: 'Injects an invalid ClientHello with TTL=3 that dies at TSPU before reaching target server.',
    splitOffset: 2,
    fakePacket: true,
    fakeTtl: 3,
    disorder: false,
  },
  {
    id: 'multidisorder',
    name: 'TCP Multi-Disorder Reassembly',
    description: 'Sends the second half of ClientHello first, followed by the first half with SEQ offset.',
    splitOffset: 24,
    fakePacket: false,
    disorder: true,
  },
  {
    id: 'case-reverse-http',
    name: 'Host Header Case Mismatch (HTTP)',
    description: 'Replaces "Host:" with "hOsT:" and splits CRLF into separate TCP segments.',
    splitOffset: 1,
    fakePacket: false,
    disorder: false,
  }
];

class DesyncEngine {
  constructor(activeStrategyId = 'split-sni-2') {
    this.setStrategy(activeStrategyId);
  }

  setStrategy(strategyId) {
    const found = STRATEGIES.find((s) => s.id === strategyId);
    if (!found) throw new Error(`Strategy ${strategyId} not found`);
    this.activeStrategy = found;
    return this.activeStrategy;
  }

  getStrategy() {
    return this.activeStrategy;
  }

  listStrategies() {
    return STRATEGIES;
  }

  /**
   * Applies desynchronization transformation to an outgoing TCP buffer (ClientHello / HTTP Request)
   * Returns an array of Buffers to send sequentially or out-of-order.
   */
  transformPayload(buffer) {
    if (!buffer || buffer.length === 0) return [];
    if (buffer.length < 2) return [{ data: buffer, isFake: false }];

    const isTls = buffer[0] === 0x16; // TLS Handshake record
    const isHttp = /^(GET |POST|HEAD|PUT |DELETE |OPTIONS )/i.test(buffer.subarray(0, 8).toString('ascii'));

    // If payload is neither TLS handshake nor HTTP, pass through unmodified
    if (!isTls && !isHttp) {
      return [{ data: buffer, isFake: false }];
    }

    let payload = buffer;
    if (isHttp && this.activeStrategy.id === 'case-reverse-http') {
      payload = Buffer.from(payload.toString('latin1').replace(/\r\nHost:/i, '\r\nhOsT:'), 'latin1');
    }

    const { splitOffset, fakePacket, disorder } = this.activeStrategy;
    const splitIndex = Math.min(Math.max(1, splitOffset), payload.length - 1);

    const part1 = payload.subarray(0, splitIndex);
    const part2 = payload.subarray(splitIndex);

    const chunks = [];

    if (fakePacket) {
      // Create a corrupted fake ClientHello that will confuse TSPU DPI state
      const fakeHeader = Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00]);
      chunks.push({ data: fakeHeader, isFake: true, ttl: this.activeStrategy.fakeTtl || 3 });
    }

    if (disorder) {
      // Reverse delivery order
      chunks.push({ data: part2, isFake: false });
      chunks.push({ data: part1, isFake: false });
    } else {
      chunks.push({ data: part1, isFake: false });
      chunks.push({ data: part2, isFake: false });
    }

    return chunks;
  }
}

module.exports = {
  STRATEGIES,
  DesyncEngine
};
