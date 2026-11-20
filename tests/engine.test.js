const test = require('node:test');
const assert = require('node:assert/strict');
const { DesyncEngine, STRATEGIES } = require('../engine/desync');
const { AutoProber } = require('../engine/probe');

test('loads at least 5 desync strategies and rejects unknown strategy', () => {
  assert.ok(STRATEGIES.length >= 5);
  const engine = new DesyncEngine('split-sni-2');
  assert.equal(engine.getStrategy().id, 'split-sni-2');
  assert.throws(() => engine.setStrategy('unknown-strategy'), /not found/);
});

test('synthesizes valid raw TLS ClientHello with SNI', () => {
  const prober = new AutoProber();
  const rawClientHello = prober.buildRawClientHello('discord.com');
  assert.ok(rawClientHello.length > 50);
  assert.equal(rawClientHello[0], 0x16);
  assert.ok(rawClientHello.includes(Buffer.from('discord.com')));
});

test('splits TLS ClientHello into 2 fragments for split-sni-2', () => {
  const engine = new DesyncEngine('split-sni-2');
  const rawClientHello = new AutoProber().buildRawClientHello('discord.com');
  const chunks = engine.transformPayload(rawClientHello);

  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].data.length, 2);
  assert.equal(chunks[1].data.length, rawClientHello.length - 2);
  assert.deepEqual(Buffer.concat(chunks.map((c) => c.data)), rawClientHello);
});

test('injects fake SNI packet with TTL=3 for fake-sni-hoplimit', () => {
  const engine = new DesyncEngine('fake-sni-hoplimit');
  const rawClientHello = new AutoProber().buildRawClientHello('youtube.com');
  const chunks = engine.transformPayload(rawClientHello);

  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].isFake, true);
  assert.equal(chunks[0].ttl, 3);
});

test('reverses fragment order for multidisorder', () => {
  const engine = new DesyncEngine('multidisorder');
  const rawClientHello = new AutoProber().buildRawClientHello('instagram.com');
  const chunks = engine.transformPayload(rawClientHello);

  assert.equal(chunks.length, 2);
  assert.equal(chunks[1].data.length, 24);
  assert.equal(chunks[0].data.length, rawClientHello.length - 24);
});

test('passes non-TLS/non-HTTP payloads through with { data, isFake } shape', () => {
  const engine = new DesyncEngine('split-sni-2');
  const sshBanner = Buffer.from('SSH-2.0-OpenSSH_9.0\r\n');
  const chunks = engine.transformPayload(sshBanner);

  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].isFake, false);
  assert.deepEqual(chunks[0].data, sshBanner);
});

test('rewrites Host header case for case-reverse-http', () => {
  const engine = new DesyncEngine('case-reverse-http');
  const req = Buffer.from('GET / HTTP/1.1\r\nHost: example.com\r\n\r\n');
  const chunks = engine.transformPayload(req);

  assert.equal(chunks.length, 2);
  const reassembled = Buffer.concat(chunks.map((c) => c.data)).toString('latin1');
  assert.match(reassembled, /\r\nhOsT: example\.com/);
});
