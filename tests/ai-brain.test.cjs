const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAiBrain } = require('../electron/ai-brain.cjs');

function makeBrain() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'memeai-ai-test-'));
  const app = { getPath: () => directory };
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(`encrypted:${value}`),
    decryptString: (value) => value.toString().replace(/^encrypted:/, '')
  };
  return { brain: createAiBrain({ app, safeStorage }), directory };
}

function responseWithText(text) {
  return new Response(JSON.stringify({
    id: 'resp_test',
    output: [{ content: [{ type: 'output_text', text }] }]
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('AI key is stored encrypted and connection status does not expose it', async () => {
  const { brain, directory } = makeBrain();
  const previousFetch = global.fetch;
  global.fetch = async (_url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer sk-test-key');
    return responseWithText('MEMEAI_CONNECTION_OK');
  };
  try {
    await brain.validateApiKey('sk-test-key');
    const status = brain.saveApiKey('sk-test-key');
    assert.equal(status.connected, true);
    assert.equal(status.model, 'gpt-6.2-sol');
    const saved = fs.readFileSync(path.join(directory, 'ai-brain-config.json'), 'utf8');
    assert.ok(!saved.includes('sk-test-key'));
    assert.ok(saved.includes('encryptedApiKey'));
    assert.equal(brain.clearApiKey().connected, false);
  } finally {
    global.fetch = previousFetch;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('AI trade decision validates model action and normalizes allocation', async () => {
  const { brain, directory } = makeBrain();
  const previousFetch = global.fetch;
  global.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.model, 'gpt-6.2-sol');
    return responseWithText(JSON.stringify({
      action: 'BUY', tokenId: 'mint-abc', allocationPct: 0.18,
      confidence: 83, reason: 'Strong liquidity and buyer activity.'
    }));
  };
  try {
    brain.saveApiKey('sk-test-key');
    const decision = await brain.getTradeDecision({ candidates: [{ tokenId: 'mint-abc' }] });
    assert.equal(decision.action, 'BUY');
    assert.equal(decision.tokenId, 'mint-abc');
    assert.equal(decision.allocationPct, 0.18);
    assert.equal(decision.confidence, 83);
  } finally {
    global.fetch = previousFetch;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('assistant web-search citations are returned for display in chat', async () => {
  const { brain, directory } = makeBrain();
  const previousFetch = global.fetch;
  global.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.tools[0].type, 'web_search');
    return new Response(JSON.stringify({
      id: 'resp_cited',
      output: [{ content: [{
        type: 'output_text',
        text: 'Here is a current research summary.',
        annotations: [{ type: 'url_citation', title: 'Official market update', url: 'https://example.com/update' }]
      }] }]
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    brain.saveApiKey('sk-test-key');
    const answer = await brain.askAssistant({ question: 'What changed recently in crypto?' });
    assert.equal(answer.text, 'Here is a current research summary.');
    assert.deepEqual(answer.sources, [{ title: 'Official market update', url: 'https://example.com/update' }]);
  } finally {
    global.fetch = previousFetch;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
