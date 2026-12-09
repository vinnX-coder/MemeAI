const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MODEL = 'gpt-6.2-sol';
const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';

function createAiBrain({ app, safeStorage }) {
  const configPath = path.join(app.getPath('userData'), 'ai-brain-config.json');

  function readConfig() {
    try {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
      return { encryptedApiKey: '', model: DEFAULT_MODEL };
    }
  }

  function getKey() {
    const config = readConfig();
    if (!config.encryptedApiKey || !safeStorage.isEncryptionAvailable()) return '';
    try {
      return safeStorage.decryptString(Buffer.from(config.encryptedApiKey, 'base64'));
    } catch {
      return '';
    }
  }

  function getStatus() {
    const config = readConfig();
    return {
      connected: Boolean(getKey()),
      model: config.model || DEFAULT_MODEL,
      provider: 'OpenAI',
      secureStorageAvailable: safeStorage.isEncryptionAvailable()
    };
  }

  function saveApiKey(value) {
    const apiKey = String(value || '').trim();
    if (!apiKey) throw new Error('Paste an OpenAI API key first.');
    if (/\s/.test(apiKey)) throw new Error('The API key appears to contain spaces or line breaks.');
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Windows secure credential storage is unavailable. MemeAI will not save the key as plain text.');
    }
    const current = readConfig();
    const encryptedApiKey = safeStorage.encryptString(apiKey).toString('base64');
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify({ encryptedApiKey, model: current.model || DEFAULT_MODEL }, null, 2), { mode: 0o600 });
    return getStatus();
  }

  function clearApiKey() {
    const current = readConfig();
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify({ encryptedApiKey: '', model: current.model || DEFAULT_MODEL }, null, 2), { mode: 0o600 });
    return getStatus();
  }

  function extractResponse(payload) {
    const chunks = [];
    const sources = [];
    for (const item of payload?.output || []) {
      for (const content of item?.content || []) {
        if (content?.type !== 'output_text' || !content.text) continue;
        chunks.push(content.text);
        for (const annotation of content.annotations || []) {
          if (annotation?.type !== 'url_citation') continue;
          const url = String(annotation.url || '');
          if (!/^https?:\/\//i.test(url)) continue;
          let fallbackTitle = 'Source';
          try { fallbackTitle = new URL(url).hostname; } catch { continue; }
          sources.push({ title: String(annotation.title || fallbackTitle).slice(0, 160), url });
        }
      }
    }
    const uniqueSources = [...new Map(sources.map((source) => [source.url, source])).values()].slice(0, 8);
    return { text: chunks.join('\n').trim(), sources: uniqueSources };
  }

  async function requestModel({ developer, userInput, jsonMode = false, webSearch = false, maxOutputTokens = 1100, apiKeyOverride = '' }) {
    const apiKey = apiKeyOverride || getKey();
    if (!apiKey) throw new Error('Connect an OpenAI API key in Settings to activate the live MemeAI brain.');
    const model = readConfig().model || DEFAULT_MODEL;
    const body = {
      model,
      input: [
        { role: 'developer', content: [{ type: 'input_text', text: developer }] },
        { role: 'user', content: [{ type: 'input_text', text: userInput }] }
      ],
      max_output_tokens: maxOutputTokens
    };
    if (jsonMode) body.text = { format: { type: 'json_object' } };
    if (webSearch) body.tools = [{ type: 'web_search' }];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(OPENAI_RESPONSES_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const apiMessage = payload?.error?.message || `OpenAI API returned HTTP ${response.status}.`;
        throw new Error(apiMessage.slice(0, 420));
      }
      const extracted = extractResponse(payload);
      if (!extracted.text) throw new Error('The model returned an empty response. Try again.');
      return { ...extracted, model, responseId: payload.id || null };
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The AI request timed out after 45 seconds.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function validateApiKey(apiKey) {
    const candidate = String(apiKey || '').trim();
    const result = await requestModel({
      apiKeyOverride: candidate,
      developer: 'You are validating a MemeAI OpenAI API connection. Reply with exactly: MEMEAI_CONNECTION_OK',
      userInput: 'Connection test. Do not add any other text.',
      maxOutputTokens: 32
    });
    if (!result.text.includes('MEMEAI_CONNECTION_OK')) throw new Error('The model responded, but the connection test did not return the expected confirmation.');
    return { ok: true, model: result.model };
  }

  async function askAssistant({ question, context = {} }) {
    const developer = [
      'You are MemeAI Assistant, a careful cryptocurrency research assistant inside a desktop app.',
      'Explain concepts clearly. For current market facts, use the web_search tool when useful and distinguish sourced facts from analysis.',
      'You do not know the future and must never claim to predict prices or guarantee returns.',
      'When discussing a token, describe risks including liquidity, holder concentration, contract permissions, manipulation, slippage and incomplete data. Never claim a token is safe from limited pool metrics.',
      'Do not ask for seed phrases, private keys or wallet passwords. Do not execute trades. Do not tell the user that an AI opinion is financial certainty.',
      'A concise answer with a clear uncertainty note is preferred.'
    ].join('\n');
    return requestModel({ developer, userInput: JSON.stringify({ question, liveMarketContext: context }), webSearch: true, maxOutputTokens: 1400 });
  }

  async function getTradeDecision(context) {
    const developer = [
      'You are MemeAI Trader, an AI analyst proposing exactly one action for a PAPER-TRADING simulator.',
      'Return a single JSON object only: {"action":"BUY|SELL|HOLD","tokenId":"exact supplied id or empty string","allocationPct":number,"confidence":number,"reason":"short explanation"}.',
      'Use only the supplied live market snapshot and open positions. Do not invent token IDs, prices, liquidity, news or indicators.',
      'BUY only when there is a compelling setup. If evidence is weak, choose HOLD. SELL only a tokenId that exists in openPositions.',
      `Active mode: ${context.riskMode || 'low'}. ${context.riskMode === 'high'
        ? 'HIGH RISK / HIGH REWARD means use a genuinely aggressive, concentrated paper-trading profile. Consider speculative momentum opportunities and larger normal price swings, while avoiding obvious rugs, collapsing liquidity, extreme sell pressure and manipulation. Size by conviction: for a BUY, use at least minimumSinglePositionPct; a moderate but valid setup may use roughly 10–18%, a strong setup 20–30%, and an exceptional setup up to maximumSinglePositionPct. If the evidence does not justify at least the minimum, choose HOLD rather than making a tiny token BUY. Do not repeatedly scalp for pennies: prefer a longer upside horizon and let a valid winner develop. The profile target is an objective, not a promised return.'
        : 'LOW RISK means prioritise selectivity, stronger liquidity and activity, smaller positions, and tighter downside control. Prefer HOLD when evidence is mixed.'}`,
      'allocationPct is a fraction of total marked portfolio equity (e.g. 0.08 means 8%), not a USD amount. In High Risk mode, a BUY allocation below minimumSinglePositionPct will be raised by Guardian to that minimum; do not ask for a micro-position. Use the conviction bands in the mode instructions and never exceed maximumSinglePositionPct or maximumTotalExposurePct. Do not spend the maximum just because it is available. The app Guardian independently clamps all values.',
      'In High Risk mode, do not sell a green position for a tiny gain. The app prevents AI-only profit-taking below minimumAiProfitExitPct (currently 40%). Prefer HOLD and let the setup develop unless the position thesis has materially broken; Guardian independently handles hard stop-loss, trailing-stop (activation after +50% observed gain), severe momentum reversal and liquidity deterioration.',
      'This product focuses on memecoins across multiple supported chains. Prefer candidates whose supplied memeClassification is Meme candidate or Possible meme. Do not treat the heuristic memeRelevanceScore as proof of legitimacy or project quality. A token marked Unclassified or blocked by Guardian must not be bought.',
      'Consider chain, DEX, profileDescription, liquidity, activity, recent 1h and 24h buy/sell pressure, 1h and 24h price changes, price-vs-entry P/L, time since entry, trailing peak, concentration and the quality of the data. In High Risk mode, do not recommend SELL merely because of ordinary short-term noise; honour the wider mode risk bands while still responding to hard invalidation, severe liquidity deterioration or meaningful momentum collapse. The confidence field is a subjective model rating, not a statistically calibrated probability.',
      'This is a demo simulation; do not promise returns. A SELL recommendation must be based on deterioration, invalidation, profit protection or risk.'
    ].join('\n');
    const result = await requestModel({ developer, userInput: JSON.stringify(context), jsonMode: true, webSearch: false, maxOutputTokens: 700 });
    let decision;
    try {
      decision = JSON.parse(result.text);
    } catch {
      const match = result.text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('The AI trading response was not valid JSON. The local safety strategy will be used.');
      decision = JSON.parse(match[0]);
    }
    const action = String(decision.action || 'HOLD').toUpperCase();
    if (!['BUY', 'SELL', 'HOLD'].includes(action)) throw new Error('The AI returned an unsupported trading action.');
    return {
      action,
      tokenId: String(decision.tokenId || ''),
      allocationPct: Number(decision.allocationPct),
      confidence: Math.max(0, Math.min(100, Number(decision.confidence) || 0)),
      reason: String(decision.reason || 'No explanation supplied by the model.').slice(0, 500),
      model: result.model
    };
  }

  return { getStatus, saveApiKey, clearApiKey, validateApiKey, askAssistant, getTradeDecision };
}

module.exports = { createAiBrain, DEFAULT_MODEL };
