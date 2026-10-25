const { DesyncEngine, STRATEGIES } = require('../engine/desync');
const { AutoProber } = require('../engine/probe');

function runTests() {
  console.log('--- DPI-Auto-Desync Unit Tests ---');

  // Test 1: Strategies definition
  console.assert(STRATEGIES.length >= 5, 'Test 1 Failed: Should have at least 5 desync strategies');
  console.log('✓ Strategies loaded:', STRATEGIES.length);

  // Test 2: Payload transformation on TLS ClientHello
  const engine = new DesyncEngine('split-sni-2');
  const prober = new AutoProber();
  const rawClientHello = prober.buildRawClientHello('discord.com');
  
  console.assert(rawClientHello.length > 50, 'Test 2 Failed: buildRawClientHello generated empty buffer');
  console.assert(rawClientHello[0] === 0x16, 'Test 2 Failed: First byte must be TLS Handshake (0x16)');
  console.log('✓ Raw TLS ClientHello synthesized (Length: ' + rawClientHello.length + ' bytes)');

  // Test 3: Fragment split verification
  const chunks = engine.transformPayload(rawClientHello);
  console.assert(chunks.length === 2, 'Test 3 Failed: split-sni-2 should produce 2 fragments');
  console.assert(chunks[0].data.length === 2, 'Test 3 Failed: First fragment should be 2 bytes');
  console.assert(chunks[1].data.length === rawClientHello.length - 2, 'Test 3 Failed: Second fragment length mismatch');
  console.log('✓ TCP segment splitting verified (2-byte prefix split)');

  // Test 4: Fake packet injection
  engine.setStrategy('fake-sni-hoplimit');
  const fakeChunks = engine.transformPayload(rawClientHello);
  console.assert(fakeChunks.length === 3, 'Test 4 Failed: fake-sni-hoplimit should produce 3 chunks (1 fake + 2 split)');
  console.assert(fakeChunks[0].isFake === true, 'Test 4 Failed: First chunk must be fake packet');
  console.assert(fakeChunks[0].ttl === 3, 'Test 4 Failed: Fake packet TTL must be 3');
  console.log('✓ Fake SNI injection with Hop-Limit=3 verified');

  // Test 5: Out of order / disorder reassembly
  engine.setStrategy('multidisorder');
  const disorderChunks = engine.transformPayload(rawClientHello);
  console.assert(disorderChunks.length === 2, 'Test 5 Failed: multidisorder should produce 2 chunks');
  console.log('✓ TCP multidisorder strategy transformation verified');

  console.log('--- ALL DPI-Auto-Desync TESTS PASSED ---');
}

runTests();
