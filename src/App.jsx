import { useEffect, useMemo, useRef, useState } from 'react';
import MarketChart from './MarketChart.jsx';
import { answerFromKnowledge, KNOWLEDGE_REVIEWED_ON, knowledgeSources } from './cryptoKnowledge.js';
import { RISK_PROFILES, scoreMarket, calculatePositionSize, evaluatePositionExit, evaluateAiSellGate } from './tradingStrategy.mjs';
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight,
  Bell, Bot, BrainCircuit, Check, ChevronDown, ChevronRight, CircleHelp,
  Clock3, Command, Database, Eye, Filter, LayoutDashboard, LockKeyhole,
  MessageCircle, MoreHorizontal, Radio, RefreshCw, ScanSearch, Search,
  Send, Settings2, ShieldCheck, ShieldAlert, Target, TrendingDown,
  TrendingUp, Wallet, Zap, ExternalLink
} from 'lucide-react';

const APP_VERSION = '0.2.3';
const STARTING_CAPITAL = 100;

const navGroups = [
  { label: 'WORKSPACE', items: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'scanner', label: 'Token scanner', icon: ScanSearch, tag: 'NEW' },
    { id: 'assistant', label: 'AI assistant', icon: MessageCircle },
    { id: 'paper', label: 'Paper trading', icon: Activity }
  ]},
  { label: 'INTELLIGENCE', items: [
    { id: 'agents', label: 'AI agent team', icon: BrainCircuit },
    { id: 'settings', label: 'Settings', icon: Settings2 }
  ]}
];

const money = (value, digits = 2) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits
}).format(value);
const compact = (value) => value >= 1_000_000 ? `$${(value / 1_000_000).toFixed(2)}M` : value >= 1_000 ? `$${(value / 1_000).toFixed(0)}K` : money(value, 0);
const signed = (value) => `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;

function BrandMark({ small = false }) {
  return <div className={`brand-mark ${small ? 'brand-mark-small' : ''}`}><span>M</span><i /></div>;
}

function TokenAvatar({ token, size = 'normal' }) {
  return <div className={`token-avatar ${size}`} style={{ '--token-color': token?.color || '#A78BFA' }}>{token?.imageUrl ? <img src={token.imageUrl} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; event.currentTarget.parentElement.textContent = token?.initials || '?'; }}/> : (token?.initials || '?')}</div>;
}

function StatusDot({ color = 'green' }) {
  return <span className={`status-dot ${color}`} />;
}

function Pill({ children, tone = 'neutral' }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

function SectionHeading({ eyebrow, title, description, action }) {
  return <div className="section-heading">
    <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {action && <div className="heading-action">{action}</div>}
  </div>;
}

function MiniChart({ down = false }) {
  const path = down
    ? 'M0 26 C18 23 24 31 39 25 S60 16 75 22 S94 34 110 30 S126 19 141 24 S160 15 178 21 S195 30 215 36'
    : 'M0 33 C14 29 24 34 39 27 S59 28 73 18 S94 26 109 14 S130 23 145 13 S162 18 178 8 S198 11 215 3';
  return <svg className="mini-chart" viewBox="0 0 215 42" preserveAspectRatio="none" aria-hidden="true"><path d={path} fill="none" stroke={down ? '#F17B91' : '#9A78F9'} strokeWidth="2.3" strokeLinecap="round" /><path d={`${path} L215 42 L0 42 Z`} fill={down ? 'rgba(241,123,145,.08)' : 'rgba(154,120,249,.10)'} /></svg>;
}

function PriceChart() {
  const points = '0,95 35,90 70,98 105,74 140,80 175,66 210,70 245,46 280,58 315,39 350,47 385,31 420,36 455,20 490,28 525,13 560,19 600,5';
  return <div className="main-chart-wrap">
    <div className="chart-y-labels"><span>$1,200</span><span>$1,150</span><span>$1,100</span><span>$1,050</span><span>$1,000</span></div>
    <svg className="main-chart" viewBox="0 0 600 130" preserveAspectRatio="none" role="img" aria-label="Illustrative simulated portfolio chart">
      <defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#9A78F9" stopOpacity=".27"/><stop offset="100%" stopColor="#9A78F9" stopOpacity="0"/></linearGradient></defs>
      {[15, 43, 71, 99, 127].map((y) => <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="rgba(255,255,255,.07)" strokeDasharray="4 6" />)}
      <polyline points={points} fill="none" stroke="#A78BFA" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <polygon points={`0,95 ${points} 600,130 0,130`} fill="url(#areaFill)" />
      <circle cx="600" cy="5" r="4" fill="#C4B5FD" stroke="#171321" strokeWidth="3" />
    </svg>
    <div className="chart-x-labels"><span>12:00 AM</span><span>04:00 AM</span><span>08:00 AM</span><span>12:00 PM</span><span>04:00 PM</span><span>NOW</span></div>
  </div>;
}

function App() {
  const [page, setPage] = useState('overview');
  const [tokens, setTokens] = useState([]);
  const [marketState, setMarketState] = useState({ status: 'loading', message: 'Connecting to cross-chain meme-market feeds…', updatedAt: null });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const marketRequestInFlight = useRef(false);
  const [cash, setCash] = useState(STARTING_CAPITAL);
  const [positions, setPositions] = useState({});
  const [trades, setTrades] = useState([]);
  const [decisionLog, setDecisionLog] = useState([]);
  const [toast, setToast] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', text: `Welcome to MemeAI Assistant. I have a curated crypto knowledge pack covering major networks, DeFi, tokenomics, memecoin risks and emerging themes. My protocol roadmap notes were reviewed on ${KNOWLEDGE_REVIEWED_ON}. The Meme Market Scanner now combines cross-chain GeckoTerminal and DexScreener discovery; A live OpenAI model can be connected in Settings; I still do not provide a full contract/holder audit unless those data sources are connected.`, sources: ['solanaChangelog', 'ethereumRoadmap'] }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [selectedToken, setSelectedToken] = useState(null);
  const [autoCycles, setAutoCycles] = useState(0);
  const [isAutopilotRunning, setIsAutopilotRunning] = useState(false);
  const [riskMode, setRiskMode] = useState('low');
  const [aiStatus, setAiStatus] = useState({ connected: false, model: 'gpt-6.2-sol', provider: 'OpenAI', secureStorageAvailable: false });
  const [isAssistantThinking, setIsAssistantThinking] = useState(false);
  const autoCycleActionRef = useRef(null);
  const positionsRef = useRef(positions);
  const riskModeRef = useRef(riskMode);
  const aiStatusRef = useRef(aiStatus);
  positionsRef.current = positions;
  riskModeRef.current = riskMode;
  aiStatusRef.current = aiStatus;

  async function refreshMarket({ silent = false } = {}) {
    if (marketRequestInFlight.current) return null;
    marketRequestInFlight.current = true;
    setIsRefreshing(true);
    try {
      if (!window.memeaiDesktop?.fetchMarketTokens) {
        throw new Error('The desktop market-data bridge is unavailable. Restart MemeAI using the desktop launcher.');
      }
      const heldPositions = Object.entries(positionsRef.current || {}).map(([id, position]) => ({
        id,
        address: position.token?.address || id,
        poolAddress: position.token?.poolAddress || '',
        networkId: position.token?.networkId || 'solana',
        dexChainId: position.token?.dexChainId || '',
        provider: position.token?.provider || 'GeckoTerminal',
        description: position.token?.description || '',
        tokenUrl: position.token?.tokenUrl || '',
        imageUrl: position.token?.imageUrl || ''
      }));
      const result = await window.memeaiDesktop.fetchMarketTokens(heldPositions);
      if (!result?.ok) throw new Error(result?.message || 'Live market data could not be loaded.');
      if (!Array.isArray(result.tokens) || result.tokens.length === 0) {
        throw new Error('The live providers returned no cross-chain markets. No sample tokens will be substituted.');
      }
      setTokens(result.tokens);
      setSelectedToken((current) => result.tokens.find((token) => token.id === current?.id) || result.tokens[0]);
      setMarketState({
        status: 'live',
        message: result.market || 'Cross-chain meme-market feeds connected',
        coverage: result.coverage || null,
        networks: result.networks || [],
        warnings: result.warnings || [],
        provider: result.provider,
        updatedAt: result.fetchedAtIso,
        cached: Boolean(result.cached),
        rateLimitedLocally: Boolean(result.rateLimitedLocally)
      });
      if (!silent) notify(`Loaded ${result.tokens.length} live markets across ${result.networks?.length || 'multiple'} networks.`);
      return result.tokens;
    } catch (error) {
      setMarketState((previous) => ({
        ...previous,
        status: 'error',
        message: error.message || 'Live market data is unavailable.'
      }));
      if (!silent) notify(error.message || 'Could not refresh live markets.');
      return null;
    } finally {
      marketRequestInFlight.current = false;
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    window.memeaiDesktop?.getAiStatus?.().then(setAiStatus).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const refreshAndMaybeTrade = async () => {
      const refreshedTokens = await refreshMarket({ silent: true });
      if (active && isAutopilotRunning && refreshedTokens?.length) {
        autoCycleActionRef.current?.(refreshedTokens);
      }
    };
    refreshAndMaybeTrade();
    const intervalId = window.setInterval(refreshAndMaybeTrade, 65_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [isAutopilotRunning]);

  const totalPositionValue = Object.entries(positions).reduce((sum, [id, position]) => {
    const token = tokens.find((item) => item.id === id) || position.token;
    return sum + (token ? token.price * position.quantity : 0);
  }, 0);
  const portfolioValue = cash + totalPositionValue;
  const totalPnl = portfolioValue - STARTING_CAPITAL;
  const totalPnlPercent = totalPnl / STARTING_CAPITAL * 100;
  const activePositions = Object.entries(positions).map(([id, position]) => {
    const token = tokens.find((item) => item.id === id) || position.token;
    if (!token) return null;
    const value = token.price * position.quantity;
    return { ...token, ...position, value, pnl: value - position.cost };
  }).filter(Boolean);

  function notify(message) {
    setToast(message);
    window.clearTimeout(notify.timeout);
    notify.timeout = window.setTimeout(() => setToast(''), 2800);
  }

  function executeBuy(token, amount, source = 'MANUAL') {
    const safeAmount = Number(amount);
    if (!token || !Number.isFinite(token.price) || token.price <= 0) return notify('A live token price is required before placing a paper order.');
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) return notify('Enter a valid amount.');
    if (safeAmount > cash) return notify('Not enough virtual cash for this order.');
    if (safeAmount > 100) return notify('Prototype risk limit: maximum $100 per paper order.');
    const quantity = safeAmount / token.price;
    setCash((previous) => previous - safeAmount);
    setPositions((previous) => {
      const current = previous[token.id] || { quantity: 0, cost: 0 };
      return { ...previous, [token.id]: { quantity: current.quantity + quantity, cost: current.cost + safeAmount, token: { ...token }, peakPrice: Math.max(Number(current.peakPrice) || token.price, token.price), lastPrice: token.price, openedAt: current.openedAt || new Date().toISOString() } };
    });
    setTrades((previous) => [{ id: `${Date.now()}-${Math.random()}`, side: 'BUY', source, token, amount: safeAmount, quantity, price: token.price, time: new Date() }, ...previous].slice(0, 30));
    notify(`${source === 'AUTO' ? 'Demo cycle' : 'Paper order'}: bought ${token.symbol}.`);
  }

  function executeSell(token, source = 'MANUAL') {
    const position = positions[token.id];
    if (!position || position.quantity <= 0) return notify('No open paper position for this token.');
    const proceeds = position.quantity * token.price;
    setCash((previous) => previous + proceeds);
    setPositions((previous) => {
      const next = { ...previous };
      delete next[token.id];
      return next;
    });
    setTrades((previous) => [{ id: `${Date.now()}-${Math.random()}`, side: 'SELL', source, token, amount: proceeds, quantity: position.quantity, price: token.price, time: new Date() }, ...previous].slice(0, 30));
    notify(`${source === 'AUTO' ? 'Autopilot' : 'Paper position'} closed: ${token.symbol}.`);
  }

  async function runDemoCycle(marketTokens = tokens) {
    const activeMode = riskModeRef.current;
    const profile = RISK_PROFILES[activeMode] || RISK_PROFILES.low;
    const livePositions = positionsRef.current || positions;
    if (!Array.isArray(marketTokens) || marketTokens.length === 0) {
      setDecisionLog([{ symbol: 'HUNTER', score: null, outcome: 'WAITING', reason: 'No live cross-chain meme-market candidates are available. The bot will not substitute fictional tokens.' }]);
      setAutoCycles((previous) => previous + 1);
      return notify('Bot is waiting for live market data.');
    }

    // Guardian checks all open positions before considering any new entries.
    const forcedExits = [];
    for (const [positionId, position] of Object.entries(livePositions)) {
      const currentToken = marketTokens.find((item) => item.id === positionId) ||
        marketTokens.find((item) => item.poolAddress && item.poolAddress === position.token?.poolAddress && item.networkId === position.token?.networkId);
      if (!currentToken) {
        setDecisionLog((previous) => [{ symbol: position.token?.symbol || 'POSITION', score: null, outcome: 'PRICE STALE', reason: 'The provider did not return a fresh price for this open pool. MemeAI will not invent a price or simulate an exit at a stale quote.' }, ...previous].slice(0, 8));
        continue;
      }
      const exit = evaluatePositionExit(position, currentToken, activeMode);
      setPositions((previous) => {
        const existing = previous[positionId];
        if (!existing) return previous;
        return {
          ...previous,
          [positionId]: {
            ...existing,
            token: { ...currentToken },
            peakPrice: exit.peakPrice || Math.max(Number(existing.peakPrice) || currentToken.price, currentToken.price),
            lastPrice: currentToken.price,
            lastObservedAt: new Date().toISOString()
          }
        };
      });
      if (exit.action === 'SELL') forcedExits.push({ token: currentToken, reason: exit.reason, pnlPct: exit.pnlPct });
    }

    if (forcedExits.length) {
      forcedExits.forEach((item) => executeSell(item.token, 'AUTO'));
      setDecisionLog(forcedExits.map((item) => ({
        symbol: item.token.symbol,
        score: null,
        outcome: 'AUTO SELL',
        reason: `Guardian closed the position at ${item.pnlPct >= 0 ? '+' : ''}${item.pnlPct.toFixed(2)}%. ${item.reason}`
      })));
      setAutoCycles((previous) => previous + 1);
      return;
    }

    const markedPositionValue = Object.entries(livePositions).reduce((sum, [id, position]) => {
      const current = marketTokens.find((item) => item.id === id || item.address === id) || position.token;
      return sum + (current ? Number(current.price || 0) * Number(position.quantity || 0) : 0);
    }, 0);
    const markedEquity = cash + markedPositionValue;
    const drawdownPct = STARTING_CAPITAL > 0 ? ((STARTING_CAPITAL - markedEquity) / STARTING_CAPITAL) * 100 : 0;
    if (drawdownPct >= profile.maxDrawdownPct) {
      setDecisionLog([{ symbol: 'GUARDIAN', score: null, outcome: 'TRADING HALTED', reason: `${profile.label} drawdown limit reached (${drawdownPct.toFixed(2)}% from the $100 starting balance). Existing positions remain visible and can still be closed.` }]);
      setAutoCycles((previous) => previous + 1);
      setIsAutopilotRunning(false);
      return notify('Guardian halted new entries at the selected risk-mode drawdown limit.');
    }

    if (Object.keys(livePositions).length >= profile.maxPositions) {
      setDecisionLog([{ symbol: 'GUARDIAN', score: null, outcome: 'HOLD', reason: `The ${profile.label.toLowerCase()} profile allows at most ${profile.maxPositions} open positions. Every existing position remains monitored for exits.` }]);
      setAutoCycles((previous) => previous + 1);
      return;
    }

    const evaluated = marketTokens.map((token) => {
      const result = scoreMarket(token, activeMode);
      const blockers = [...result.blockers];
      if (livePositions[token.id]) blockers.push('position already open');
      return { token, ...result, blockers };
    }).sort((a, b) => Number(Boolean(b.token.memeCandidate)) - Number(Boolean(a.token.memeCandidate)) || b.score - a.score);
    const eligible = evaluated.filter((item) => item.blockers.length === 0 && item.score >= profile.minScore);
    const report = evaluated.slice(0, 6).map((item) => ({
      symbol: item.token.symbol,
      score: item.score,
      outcome: eligible.includes(item) ? 'ELIGIBLE' : 'REJECTED',
      reason: eligible.includes(item)
        ? `Passed ${profile.label.toLowerCase()} filters; buy share ${(item.buyShare * 100).toFixed(0)}%.`
        : (item.blockers[0] || `Strategy score ${item.score}/100 is below the ${profile.minScore}-point threshold.`)
    }));

    let selected = null;
    let modelReason = '';
    let modelAllocationPct = null;
    let modelAction = 'HOLD';
    let modelFailed = false;
    const liveAiStatus = aiStatusRef.current;
    if (liveAiStatus.connected && window.memeaiDesktop?.getTradeDecision && (eligible.length > 0 || Object.keys(livePositions).length > 0)) {
      try {
        const modelResult = await window.memeaiDesktop.getTradeDecision({
          riskMode: activeMode,
          riskLimits: {
            minimumSinglePositionPct: profile.minAllocationPct,
            maximumSinglePositionPct: profile.maxPositionPct,
            maximumTotalExposurePct: profile.maxExposurePct,
            maximumOpenPositions: profile.maxPositions,
            hardStopLossPct: profile.stopLossPct,
            takeProfitPct: profile.takeProfitPct,
            trailingActivationPct: profile.trailingActivationPct,
            trailingDropPct: profile.trailingDropPct,
            minimumAiProfitExitPct: profile.minimumAiProfitExitPct || null,
            maximumDrawdownPct: profile.maxDrawdownPct
          },
          portfolio: { startingBalance: STARTING_CAPITAL, cash, markedEquity, openExposure: markedPositionValue },
          candidates: evaluated.slice(0, 14).map((item) => ({
            tokenId: item.token.id,
            symbol: item.token.symbol,
            name: item.token.name,
            chain: item.token.chainName,
            networkId: item.token.networkId,
            dex: item.token.source,
            memeClassification: item.token.memeLabel,
            memeRelevanceScore: item.token.memeScore,
            profileDescription: item.token.description,
            discoverySources: item.token.discoverySources,
            price: item.token.price,
            change1hPct: item.token.change1h,
            change24hPct: item.token.change,
            volume24hUsd: item.token.volume,
            liquidityUsd: item.token.liquidity,
            buys1h: item.token.buys1h,
            sells1h: item.token.sells1h,
            buys24h: item.token.buys24h,
            sells24h: item.token.sells24h,
            transactions24h: item.token.txns24h,
            score: item.score,
            guardianPassed: item.blockers.length === 0,
            blockers: item.blockers
          })),
          openPositions: Object.entries(livePositions).map(([id, position]) => {
            const token = marketTokens.find((item) => item.id === id || item.address === id) || position.token;
            const currentValue = Number(token?.price || 0) * Number(position.quantity || 0);
            return {
              tokenId: id,
              symbol: token?.symbol || position.token?.symbol,
              chain: token?.chainName || position.token?.chainName,
              dex: token?.source || position.token?.source,
              memeClassification: token?.memeLabel || position.token?.memeLabel,
              averageEntryPrice: position.cost / Math.max(position.quantity, 1e-12),
              currentPrice: token?.price || 0,
              pnlPct: position.cost > 0 ? ((currentValue - position.cost) / position.cost) * 100 : 0,
              priceChange1hPct: token?.change1h || 0,
              priceChange24hPct: token?.change || 0,
              liquidityUsd: token?.liquidity || 0,
              buys1h: token?.buys1h || 0,
              sells1h: token?.sells1h || 0,
              buys24h: token?.buys24h || 0,
              sells24h: token?.sells24h || 0
            };
          })
        });
        if (modelResult?.ok && modelResult.decision) {
          modelAction = modelResult.decision.action;
          modelReason = modelResult.decision.reason || 'GPT reviewed the current market snapshot.';
          modelAllocationPct = modelResult.decision.allocationPct;
          if (modelAction === 'SELL') {
            const positionId = modelResult.decision.tokenId;
            const position = livePositions[positionId];
            const token = marketTokens.find((item) => item.id === positionId || item.address === positionId);
            if (position && token) {
              const aiSellGate = evaluateAiSellGate(position, token, activeMode);
              if (!aiSellGate.allowed) {
                setDecisionLog([{ symbol: token.symbol, score: null, outcome: 'AI SELL HELD', reason: `${aiSellGate.reason} GPT's suggestion: ${modelReason}` }]);
                setAutoCycles((previous) => previous + 1);
                return;
              }
              executeSell(token, 'AUTO');
              setDecisionLog([{ symbol: token.symbol, score: null, outcome: 'AI SELL', reason: `${modelReason} ${aiSellGate.reason}` }]);
              setAutoCycles((previous) => previous + 1);
              return;
            }
            setDecisionLog([{ symbol: 'GUARDIAN', score: null, outcome: 'SELL REJECTED', reason: 'GPT requested a sale for a position without a fresh, matching market price. Guardian rejected the order.' }]);
            setAutoCycles((previous) => previous + 1);
            return;
          }
          if (modelAction === 'HOLD') {
            setDecisionLog([{ symbol: 'MEMEAI BRAIN', score: modelResult.decision.confidence, outcome: 'AI HOLD', reason: modelReason }, ...report.slice(0, 4)]);
            setAutoCycles((previous) => previous + 1);
            return;
          }
          if (modelAction === 'BUY') {
            selected = eligible.find((item) => item.token.id === modelResult.decision.tokenId) || null;
            if (!selected) {
              setDecisionLog([{ symbol: 'GUARDIAN', score: null, outcome: 'BUY REJECTED', reason: 'GPT proposed a token that did not pass the active risk profile. Guardian rejected the buy.' }, ...report.slice(0, 4)]);
              setAutoCycles((previous) => previous + 1);
              return;
            }
          }
        } else {
          modelFailed = true;
          modelReason = modelResult?.message || 'GPT was unavailable; local strategy fallback will be used.';
        }
      } catch (error) {
        modelFailed = true;
        modelReason = error?.message || 'GPT request failed; local strategy fallback will be used.';
      }
    }

    // Local strategy remains available when no API key is connected or a model call fails.
    if (!selected && (!liveAiStatus.connected || modelFailed)) {
      selected = eligible[0] || null;
    }

    if (!selected) {
      setDecisionLog([{ symbol: 'GUARDIAN', score: null, outcome: 'NO TRADE', reason: modelReason || 'No market passed all entry filters. MemeAI protected the virtual balance and skipped this cycle.' }, ...report]);
      setAutoCycles((previous) => previous + 1);
      return;
    }

    const size = calculatePositionSize({
      score: selected.score,
      equity: markedEquity,
      cash,
      exposure: markedPositionValue,
      mode: activeMode,
      requestedAllocationPct: modelAction === 'BUY' && Number.isFinite(modelAllocationPct) ? modelAllocationPct : null
    });
    if (size.amount < 3) {
      setDecisionLog([{ symbol: selected.token.symbol, score: selected.score, outcome: 'BUY BLOCKED', reason: 'Guardian calculated less than $3 of available allocation after cash and exposure limits. No order was placed.' }]);
      setAutoCycles((previous) => previous + 1);
      return;
    }
    setDecisionLog([{
      symbol: selected.token.symbol,
      score: selected.score,
      outcome: 'PAPER BUY',
      reason: `${liveAiStatus.connected && modelAction === 'BUY' ? 'GPT selected this market. ' : 'Local strategy selected this market. '}Guardian capped allocation at ${money(size.amount)} (${(size.amount / Math.max(markedEquity, 1) * 100).toFixed(1)}% of equity). ${profile.label}: stop-loss -${profile.stopLossPct}%, take-profit +${profile.takeProfitPct}%. ${modelReason}`
    }, ...report.filter((item) => item.symbol !== selected.token.symbol)]);
    setAutoCycles((previous) => previous + 1);
    executeBuy(selected.token, size.amount, 'AUTO');
  }

  autoCycleActionRef.current = runDemoCycle;

  function resetDemo() {
    setIsAutopilotRunning(false);
    setCash(STARTING_CAPITAL);
    setPositions({});
    setTrades([]);
    setDecisionLog([]);
    setAutoCycles(0);
    notify('Demo account reset to $100.00 virtual cash.');
  }

  function toggleAutopilot() {
    if (isAutopilotRunning) {
      setIsAutopilotRunning(false);
      notify('Paper autopilot stopped. Open positions are unchanged.');
      return;
    }
    if (marketState.status !== 'live' || !tokens.length) {
      notify('Wait for live cross-chain market data before starting the bot.');
      return;
    }
    setIsAutopilotRunning(true);
    notify('Paper autopilot started. It will refresh markets and evaluate about once per minute.');
  }

  async function sendMessage(text = chatInput) {
    const question = text.trim();
    if (!question || isAssistantThinking) return;
    setChatMessages((previous) => [...previous, { role: 'user', text: question }]);
    setChatInput('');
    if (aiStatusRef.current.connected && window.memeaiDesktop?.askAi) {
      setIsAssistantThinking(true);
      try {
        const result = await window.memeaiDesktop.askAi({
          question,
          context: {
            selectedToken: selectedToken ? {
              symbol: selectedToken.symbol, name: selectedToken.name, address: selectedToken.address,
              chain: selectedToken.chainName, networkId: selectedToken.networkId, dex: selectedToken.source, memeClassification: selectedToken.memeLabel, description: selectedToken.description,
              priceUsd: selectedToken.price, change24hPct: selectedToken.change,
              liquidityUsd: selectedToken.liquidity, volume24hUsd: selectedToken.volume,
              buys24h: selectedToken.buys24h, sells24h: selectedToken.sells24h
            } : null,
            marketUpdatedAt: marketState.updatedAt,
            liveMarketSample: tokens.slice(0, 10).map((token) => ({
              symbol: token.symbol, chain: token.chainName, dex: token.source, memeClassification: token.memeLabel, memeRelevanceScore: token.memeScore, priceUsd: token.price, change24hPct: token.change,
              liquidityUsd: token.liquidity, volume24hUsd: token.volume,
              buys24h: token.buys24h, sells24h: token.sells24h
            }))
          }
        });
        if (result?.ok && result.text) {
          setChatMessages((previous) => [...previous, { role: 'assistant', text: result.text, model: result.model, webSources: result.sources || [] }]);
        } else {
          const fallback = answerFromKnowledge(question);
          setChatMessages((previous) => [...previous, { role: 'assistant', text: `${fallback.text}\n\nLive GPT request failed: ${result?.message || 'Unknown error'}. This answer came from MemeAI's local reference pack.`, sources: fallback.sources }]);
        }
      } catch (error) {
        const fallback = answerFromKnowledge(question);
        setChatMessages((previous) => [...previous, { role: 'assistant', text: `${fallback.text}\n\nLive GPT request failed: ${error.message}. This answer came from MemeAI's local reference pack.`, sources: fallback.sources }]);
      } finally {
        setIsAssistantThinking(false);
      }
      return;
    }
    const result = answerFromKnowledge(question);
    window.setTimeout(() => setChatMessages((previous) => [...previous, { role: 'assistant', text: result.text, sources: result.sources }]), 260);
  }

  function openScannerFor(token) {
    setSelectedToken(token);
    setPage('scanner');
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand-lockup"><BrandMark /><div className="brand-text"><strong>memeai</strong><span>INTELLIGENCE TERMINAL</span></div></div>
      <div className="workspace-switcher"><div className="workspace-avatar">F</div><div className="workspace-copy"><b>Founder workspace</b><span>Personal environment</span></div><ChevronDown size={15}/></div>
      <nav className="side-nav">
        {navGroups.map((group) => <div className="nav-group" key={group.label}>
          <div className="nav-label">{group.label}</div>
          {group.items.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}>
              <Icon size={17} strokeWidth={1.8}/><span>{item.label}</span>{item.tag && <em>{item.tag}</em>}
            </button>;
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-status"><div className="status-icon"><ShieldCheck size={17}/></div><div><b>Guardian systems</b><span><StatusDot/> Demo protection active</span></div></div>
        <button className="help-link" onClick={() => setPage('settings')}><CircleHelp size={16}/> Help & documentation <ArrowUpRight size={13}/></button>
        <div className="profile-row"><div className="profile-avatar">F</div><div className="profile-info"><b>Founder</b><span>Local prototype</span></div><MoreHorizontal size={18}/></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14}/><b>{navGroups.flatMap((group) => group.items).find((item) => item.id === page)?.label || 'Overview'}</b></div>
        <div className="topbar-actions">
          <div className="global-search"><Search size={15}/><span>Search anything...</span><kbd><Command size={10}/> K</kbd></div>
          <div className="top-divider"/>
          <button className="icon-button" title="Notifications" onClick={() => notify('No new notifications in this prototype.')}><Bell size={17}/><i/></button>
          <div className="top-user"><div className="profile-avatar small">F</div><ChevronDown size={14}/></div>
        </div>
      </header>

      <div className="content-area">
        {page === 'overview' && <OverviewPage tokens={tokens} marketState={marketState} onRefresh={() => refreshMarket()} isRefreshing={isRefreshing} cash={cash} portfolioValue={portfolioValue} totalPnl={totalPnl} totalPnlPercent={totalPnlPercent} activePositions={activePositions} trades={trades} onOpenScanner={openScannerFor} onNavigate={setPage} />}
        {page === 'scanner' && <ScannerPage tokens={tokens} marketState={marketState} isRefreshing={isRefreshing} onRefresh={() => refreshMarket()} selectedToken={selectedToken} onSelect={setSelectedToken} onPaperTrade={(token) => { setSelectedToken(token); setPage('paper'); }} notify={notify} />}
        {page === 'assistant' && <AssistantPage messages={chatMessages} input={chatInput} setInput={setChatInput} onSend={sendMessage} aiStatus={aiStatus} isThinking={isAssistantThinking} />}
        {page === 'paper' && <PaperTradingPage tokens={tokens} marketState={marketState} decisionLog={decisionLog} cash={cash} portfolioValue={portfolioValue} totalPnl={totalPnl} positions={activePositions} trades={trades} selectedToken={selectedToken} onSelectToken={setSelectedToken} onBuy={executeBuy} onSell={executeSell} onDemoCycle={runDemoCycle} onToggleAutopilot={toggleAutopilot} onResetDemo={resetDemo} isAutopilotRunning={isAutopilotRunning} autoCycles={autoCycles} riskMode={riskMode} onRiskModeChange={setRiskMode} aiStatus={aiStatus} />}
        {page === 'agents' && <AgentsPage />}
        {page === 'settings' && <SettingsPage notify={notify} aiStatus={aiStatus} onAiStatusChange={setAiStatus} />}
      </div>
      <footer className="app-footer"><span><StatusDot color={marketState.status === 'live' ? 'green' : marketState.status === 'error' ? 'red' : 'yellow'}/> {marketState.status === 'live' ? 'LIVE CROSS-CHAIN DEX DATA' : marketState.status === 'error' ? 'MARKET FEED UNAVAILABLE' : 'CONNECTING MARKET FEEDS'}</span><span>MEMEAI v{APP_VERSION} <i/> PROTOTYPE BUILD</span><span>NOT FINANCIAL ADVICE</span></footer>
    </main>
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </div>;
}

function OverviewPage({ tokens, marketState, onRefresh, isRefreshing, cash, portfolioValue, totalPnl, totalPnlPercent, activePositions, trades, onOpenScanner, onNavigate }) {
  return <>
    <div className="welcome-row"><div><div className="eyebrow">CROSS-CHAIN MARKET INTELLIGENCE <span className="eyebrow-line"/></div><h1>Good afternoon, Founder <span className="wave-mark">✦</span></h1><p>Your workspace discovers new and trending DEX tokens across supported chains. Your $100 demo balance is virtual; all orders are simulated.</p></div><div className="welcome-actions"><Pill tone="purple"><span className="live-dot"/> DEMO ENVIRONMENT</Pill><button className="button-secondary" onClick={() => onNavigate('scanner')}><ScanSearch size={15}/> Open scanner</button></div></div>
    <div className={`notice-banner ${marketState.status === 'live' ? 'notice-live' : ''}`}><div className="notice-icon">{marketState.status === 'live' ? <Radio size={17}/> : <AlertTriangle size={17}/>}</div><div><b>{marketState.status === 'live' ? 'Live cross-chain meme-market discovery' : 'Live market feed not connected'}</b><span>{marketState.status === 'live' ? `${marketState.coverage?.tokens || tokens.length} markets across ${marketState.coverage?.networks || marketState.networks?.length || 'multiple'} networks using GeckoTerminal and DexScreener discovery. Last update: ${marketState.updatedAt ? new Date(marketState.updatedAt).toLocaleTimeString() : 'just now'}. Paper trading only.` : marketState.message}</span></div><button onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? 'Refreshing…' : 'Refresh markets'} <RefreshCw size={13}/></button></div>
    <div className="stats-grid">
      <StatCard label="PAPER PORTFOLIO VALUE" value={money(portfolioValue)} delta={`${totalPnl >= 0 ? '+' : ''}${money(totalPnl)} (${signed(totalPnlPercent)})`} positive={totalPnl >= 0} icon={Wallet} footer="Virtual balance + open positions"/>
      <StatCard label="AVAILABLE VIRTUAL CASH" value={money(cash)} delta="Ready for simulation" positive icon={CoinsIcon} footer="No real funds connected"/>
      <StatCard label="OPEN POSITIONS" value={String(activePositions.length).padStart(2, '0')} delta="Paper positions" positive icon={Target} footer="Tracked in this local session"/>
      <StatCard label="AI AGENTS" value="04" delta="Prototype team" positive icon={BrainCircuit} footer="Demo status — not autonomous AI"/>
    </div>
    <div className="overview-grid">
      <section className="panel portfolio-panel">
        <div className="panel-header"><div><div className="eyebrow">SIMULATED PERFORMANCE</div><h2>Portfolio overview</h2></div><button className="select-button">Today <ChevronDown size={14}/></button></div>
        <div className="portfolio-total"><strong>{money(portfolioValue)}</strong><span className={totalPnl >= 0 ? 'positive-text' : 'negative-text'}>{totalPnl >= 0 ? <ArrowUpRight size={15}/> : <ArrowDownRight size={15}/>} {money(Math.abs(totalPnl))} ({signed(totalPnlPercent)}) <small>total P/L</small></span></div>
        <PriceChart />
        <div className="chart-legend"><span><i className="legend-dot violet"/> Portfolio value</span><span className="muted-legend">Illustrative chart · no historical account data</span></div>
      </section>
      <section className="panel agent-panel">
        <div className="panel-header"><div><div className="eyebrow">YOUR AI WORKFORCE</div><h2>Agent team</h2></div><button className="text-button" onClick={() => onNavigate('agents')}>View team <ArrowRight size={14}/></button></div>
        <div className="agent-list compact-agents">
          <AgentRow icon={ScanSearch} name="Hunter" role="Opportunity discovery" color="violet" status="Demo ready"/>
          <AgentRow icon={Eye} name="Analyst" role="Token research" color="blue" status="Demo ready"/>
          <AgentRow icon={Zap} name="Trader" role="Strategy evaluation" color="orange" status="Demo ready"/>
          <AgentRow icon={ShieldCheck} name="Guardian" role="Risk oversight" color="green" status="Rules loaded"/>
        </div>
        <div className="agent-footnote"><ShieldCheck size={14}/> Guardian is a UI prototype; no live orders can be approved.</div>
      </section>
    </div>
    <div className="lower-grid">
      <section className="panel market-panel">
        <div className="panel-header"><div><div className="eyebrow">LIVE PUMPSWAP MARKET WATCH</div><h2>Tokens to explore</h2></div><button className="text-button" onClick={() => onNavigate('scanner')}>Open scanner <ArrowRight size={14}/></button></div>
        {tokens.length ? <TokenTable tokens={tokens.slice(0, 4)} onSelect={onOpenScanner} compact/> : <div className="empty-state">{marketState.message}</div>}
      </section>
      <section className="panel activity-panel">
        <div className="panel-header"><div><div className="eyebrow">LOCAL SIMULATION LOG</div><h2>Recent activity</h2></div><button className="icon-button subtle" onClick={() => onNavigate('paper')}><ArrowUpRight size={16}/></button></div>
        {trades.length ? <div className="activity-list">{trades.slice(0, 4).map((trade) => <ActivityRow trade={trade} key={trade.id}/>)}</div> : <div className="empty-activity"><div className="empty-icon"><Activity size={20}/></div><b>No activity yet</b><span>Your simulated trades will appear here.</span><button className="text-button" onClick={() => onNavigate('paper')}>Open paper trading <ArrowRight size={13}/></button></div>}
      </section>
    </div>
  </>;
}

function CoinsIcon(props) { return <div className="coin-stack-icon"><span/><span/><span/></div>; }

function StatCard({ label, value, delta, positive, icon: Icon, footer }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={17}/></div></div><div className="stat-value">{value}</div><div className={`stat-delta ${positive ? 'positive-text' : 'negative-text'}`}>{positive ? <TrendingUp size={13}/> : <TrendingDown size={13}/>} {delta}</div><div className="stat-footer">{footer}</div></div>;
}

function AgentRow({ icon: Icon, name, role, color, status }) {
  return <div className="agent-row"><div className={`agent-icon ${color}`}><Icon size={17}/></div><div className="agent-copy"><b>{name}</b><span>{role}</span></div><span className="agent-status"><StatusDot/>{status}</span></div>;
}

function TokenTable({ tokens, onSelect, compact: compactMode = false }) {
  return <div className={`table-wrap ${compactMode ? 'compact-table' : ''}`}><table className="data-table"><thead><tr><th>TOKEN</th><th>PRICE</th><th>24H CHANGE</th><th>24H VOLUME</th><th>MARKET SIGNAL</th><th/></tr></thead><tbody>
    {tokens.map((token) => <tr key={token.id} onClick={() => onSelect(token)} className="clickable-row"><td><div className="token-cell"><TokenAvatar token={token}/><div><b>{token.name}</b><span>{token.symbol} · {token.chainName || token.networkId || 'Unknown chain'} · {token.source || 'DEX'} · {token.memeLabel || 'Unclassified'}</span></div></div></td><td className="mono">{money(token.price, token.price < .000001 ? 10 : token.price < .0001 ? 8 : token.price < .001 ? 6 : 4)}</td><td><span className={token.change >= 0 ? 'positive-text' : 'negative-text'}>{signed(token.change)}</span></td><td className="mono">{compact(token.volume)}</td><td><Pill tone={token.signal === 'Active market' ? 'green' : token.signal === 'Limited activity' ? 'yellow' : 'red'}>{token.signal}</Pill></td><td><button className="row-arrow" aria-label={`View ${token.name}`}><ChevronRight size={16}/></button></td></tr>)}
  </tbody></table></div>;
}

function ScannerPage({ tokens, marketState, isRefreshing, onRefresh, selectedToken, onSelect, onPaperTrade, notify }) {
  const [query, setQuery] = useState('');
  const [signalFilter, setSignalFilter] = useState('All signals');
  const [chainFilter, setChainFilter] = useState('All chains');
  const [memeFilter, setMemeFilter] = useState('All discovered');
  const chains = [...new Set(tokens.map((token) => token.chainName || token.networkId).filter(Boolean))].sort();
  const filtered = tokens.filter((token) => `${token.name} ${token.symbol} ${token.address}`.toLowerCase().includes(query.toLowerCase()) && (signalFilter === 'All signals' || token.signal === signalFilter) && (chainFilter === 'All chains' || (token.chainName || token.networkId) === chainFilter) && (memeFilter === 'All discovered' || (memeFilter === 'Meme candidates' ? token.memeCandidate : !token.memeCandidate)));
  const selected = selectedToken || tokens[0] || null;
  const updatedLabel = marketState.updatedAt ? new Date(marketState.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'not yet updated';
  return <>
    <SectionHeading eyebrow="MULTI-CHAIN DISCOVERY" title="Meme market scanner" description="Explore newly discovered and trending DEX tokens across supported chains, with token profiles and market data from multiple providers." action={<button className="button-primary" onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? <RefreshCw size={15} className="spin"/> : <ScanSearch size={15}/>} {isRefreshing ? 'Refreshing live markets…' : 'Refresh live markets'}</button>}/>
    <div className={`scan-summary ${marketState.status === 'live' ? 'market-connected' : 'market-disconnected'}`}><div className="scan-summary-icon">{marketState.status === 'live' ? <Radio size={18}/> : <Database size={18}/>}</div><div><b>{marketState.status === 'live' ? `${tokens.length} cross-chain markets loaded` : marketState.status === 'loading' ? 'Connecting to cross-chain market data…' : 'Live market data unavailable'}</b><span>{marketState.status === 'live' ? `${marketState.provider || 'Market providers'} · ${marketState.coverage?.memeCandidates ?? 0} possible meme candidates · ${marketState.networks?.length || 0} networks · Updated ${updatedLabel}` : marketState.message}</span></div><Pill tone={marketState.status === 'live' ? 'green' : marketState.status === 'error' ? 'red' : 'yellow'}>{marketState.status === 'live' ? 'LIVE DATA' : marketState.status === 'error' ? 'OFFLINE' : 'CONNECTING'}</Pill></div>
    <div className="market-feed-note"><b>Coverage note:</b> MemeAI combines GeckoTerminal new/trending pools with DexScreener token profiles, boosts and pair data. Meme labels are heuristic hints based on available names, symbols and descriptions—not a definitive classification. This is broad multi-chain discovery, not a guarantee of every token or every ungraduated launchpad coin. Direct Pump.fun bonding-curve streaming is a separate integration. Market signals are not contract audits or safety scores.</div>
    <div className="scanner-layout">
      <section className="panel scanner-main-panel">
        <div className="scanner-toolbar"><div className="search-field"><Search size={16}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, ticker or mint address…"/></div><select value={chainFilter} onChange={(event) => setChainFilter(event.target.value)}><option>All chains</option>{chains.map((chain) => <option key={chain}>{chain}</option>)}</select><select value={memeFilter} onChange={(event) => setMemeFilter(event.target.value)}><option>All discovered</option><option>Meme candidates</option><option>Other tokens</option></select><select value={signalFilter} onChange={(event) => setSignalFilter(event.target.value)}><option>All signals</option><option>Active market</option><option>Limited activity</option><option>Thin liquidity</option></select><button className="icon-button subtle" onClick={() => { setQuery(''); setSignalFilter('All signals'); setChainFilter('All chains'); setMemeFilter('All discovered'); }} title="Clear filters"><Filter size={16}/></button></div>
        {selected && <MarketChart token={selected} />}
        <TokenTable tokens={filtered} onSelect={onSelect}/>
        {!filtered.length && <div className="empty-state">{tokens.length ? 'No discovered markets match those filters.' : 'No fictional fallback tokens are shown. Refresh the live feed or try again later.'}</div>}
      </section>
      <aside className="panel token-detail-panel">
        {selected ? <>
          <div className="detail-topline"><span className="eyebrow">SELECTED LIVE MARKET</span><Pill tone="green">{selected.chainName || selected.networkId || 'DEX'}</Pill></div>
          <div className="detail-token"><TokenAvatar token={selected} size="large"/><div><h2>{selected.name}</h2><span>{selected.symbol} · {selected.chainName || selected.networkId} · {selected.source || 'DEX'} · {selected.memeLabel || 'Unclassified'}</span></div></div>
          <div className="detail-price">{money(selected.price, selected.price < .000001 ? 10 : selected.price < .0001 ? 8 : selected.price < .001 ? 6 : 4)}<span className={selected.change >= 0 ? 'positive-text' : 'negative-text'}>{signed(selected.change)} <small>24h</small></span></div>
          <div className="detail-metrics"><div><span>24H VOLUME</span><b>{compact(selected.volume)}</b></div><div><span>LIQUIDITY</span><b>{compact(selected.liquidity)}</b></div><div><span>24H TRANSACTIONS</span><b>{Number(selected.txns24h || 0).toLocaleString('en-US')}</b></div><div><span>MARKET SIGNAL</span><Pill tone={selected.signal === 'Active market' ? 'green' : selected.signal === 'Limited activity' ? 'yellow' : 'red'}>{selected.signal}</Pill></div></div>
          <div className="token-address"><span>TOKEN ADDRESS</span><code>{selected.address}</code><button className="text-button" onClick={() => { navigator.clipboard?.writeText(selected.address); notify('Mint address copied.'); }}>Copy</button></div>
          <div className="risk-note"><ShieldAlert size={16}/><span><b>Market-data limitation.</b> This is not a contract, holder-distribution, freeze/mint-authority or developer-wallet audit. Liquidity and volume can change quickly.</span></div>
          <div className="detail-actions"><a className="button-secondary" href={selected.tokenUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Token page</a>{selected.poolUrl && <a className="button-secondary" href={selected.poolUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Pool chart</a>}</div>
          <button className="button-primary full-width" onClick={() => onPaperTrade(selected)}><Activity size={15}/> Open in paper trading <ArrowRight size={14}/></button>
        </> : <div className="empty-market-detail"><Database size={26}/><b>No token selected</b><span>When live markets load, select a row to inspect it here.</span></div>}
      </aside>
    </div>
  </>;
}

function AssistantPage({ messages, input, setInput, onSend, aiStatus, isThinking }) {
  const prompts = ['What is happening with Solana in 2026?', 'Explain Ethereum Glamsterdam', 'What could shape crypto in 2027?', 'How do I spot a rug pull?'];
  return <>
    <SectionHeading eyebrow="ASK. LEARN. INVESTIGATE." title="MemeAI Assistant" description={aiStatus.connected ? `Live GPT brain connected (${aiStatus.model}) with current market context and web research.` : 'Explore the local crypto knowledge pack. Connect an OpenAI API key in Settings to activate live GPT answers.'} action={<Pill tone={aiStatus.connected ? 'green' : 'purple'}>{aiStatus.connected ? 'GPT BRAIN CONNECTED' : 'LOCAL KNOWLEDGE MODE'}</Pill>}/>
    <div className="assistant-layout">
      <section className="panel chat-panel">
        <div className="chat-header"><div className="assistant-avatar"><BrainCircuit size={20}/></div><div><b>MemeAI Assistant</b><span><StatusDot color={aiStatus.connected ? 'green' : 'yellow'}/> {aiStatus.connected ? `${aiStatus.model} connected` : 'Local knowledge available'}</span></div><div className="chat-header-right"><Pill tone={aiStatus.connected ? 'green' : 'yellow'}>{aiStatus.connected ? 'LIVE GPT' : 'NO LIVE LLM'}</Pill><button className="icon-button subtle" title="More"><MoreHorizontal size={17}/></button></div></div>
        <div className="chat-messages">
          <div className="chat-day-divider"><span>TODAY</span></div>
          {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={index}><div className={`chat-message-avatar ${message.role}`}>{message.role === 'assistant' ? <BrainCircuit size={15}/> : 'F'}</div><div className="chat-bubble-wrap"><span className="chat-author">{message.role === 'assistant' ? 'MEMEAI ASSISTANT' : 'YOU'}</span><div className="chat-bubble">{message.text}</div>{message.model && <small className="chat-model-label">Answered by {message.model}</small>}{message.sources?.length > 0 && <div className="chat-sources"><span>LOCAL REFERENCES</span>{message.sources.map((sourceId) => { const source = knowledgeSources[sourceId]; return source ? <a key={sourceId} href={source.url} target="_blank" rel="noreferrer">{source.publisher}: {source.title} ↗</a> : null; })}</div>}{message.webSources?.length > 0 && <div className="chat-sources"><span>WEB SOURCES</span>{message.webSources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a>)}</div>}</div></div>)}{isThinking && <div className="chat-thinking"><BrainCircuit size={15}/> MemeAI is researching…</div>}
        </div>
        <div className="prompt-suggestions"><span>TRY ASKING</span>{prompts.map((prompt) => <button key={prompt} onClick={() => onSend(prompt)}>{prompt}</button>)}</div>
        <form className="chat-input-wrap" onSubmit={(event) => { event.preventDefault(); onSend(); }}><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask anything about crypto…"/><button type="submit" disabled={!input.trim()}><Send size={16}/></button></form>
        <div className="chat-disclaimer">{aiStatus.connected ? 'GPT-powered research with web search and current cross-chain market context. Market data can be incomplete or delayed; future prices cannot be known.' : `Local knowledge retrieval — not a connected LLM. Live cross-chain market discovery is available in Meme Market Scanner; roadmap notes last reviewed ${KNOWLEDGE_REVIEWED_ON}.` } Not financial advice.</div>
      </section>
      <aside className="assistant-side">
        <div className="panel assistant-capabilities"><div className="eyebrow">KNOWLEDGE PACK · REVIEWED {KNOWLEDGE_REVIEWED_ON.toUpperCase()}</div><h3>Crypto research foundations.</h3><p>This local reference pack helps explain crypto concepts and selected 2026–2027 protocol roadmaps. It is not a substitute for live market data.</p><div className="capability-row"><ScanSearch size={16}/><span><b>Token risk concepts</b><small>Liquidity, authorities, holders and scams</small></span><Pill tone="green">LOADED</Pill></div><div className="capability-row"><Database size={16}/><span><b>Protocol roadmaps</b><small>Solana and Ethereum development updates</small></span><Pill tone="green">LOADED</Pill></div><div className="capability-row"><ShieldCheck size={16}/><span><b>Future trend analysis</b><small>Scenarios, evidence and uncertainty</small></span><Pill tone="green">LOADED</Pill></div></div>
        <div className="panel knowledge-sources"><div className="eyebrow">OFFICIAL REFERENCE SOURCES</div><div className="knowledge-source-list">{['solanaUpgrades', 'solanaChangelog', 'ethereumRoadmap', 'glamsterdam', 'ethereumPriorities', 'bitcoinDev'].map((sourceId) => { const source = knowledgeSources[sourceId]; return <a key={sourceId} href={source.url} target="_blank" rel="noreferrer"><span><b>{source.title}</b><small>{source.publisher}</small></span><ArrowUpRight size={14}/></a>; })}</div></div>
        <div className="panel assistant-safety"><div className="safety-icon"><LockKeyhole size={17}/></div><div><b>Your keys stay yours</b><span>This prototype never asks for wallet seed phrases, private keys or exchange credentials.</span></div></div>
      </aside>
    </div>
  </>;
}

function PaperTradingPage({ tokens, marketState, decisionLog, cash, portfolioValue, totalPnl, positions, trades, selectedToken, onSelectToken, onBuy, onSell, onDemoCycle, onToggleAutopilot, onResetDemo, isAutopilotRunning, autoCycles, riskMode, onRiskModeChange, aiStatus }) {
  const [amount, setAmount] = useState('25');
  const [showAllTrades, setShowAllTrades] = useState(false);
  const chosen = selectedToken || tokens[0] || null;
  if (!chosen) return <><SectionHeading eyebrow="SIMULATE WITHOUT REAL FUNDS" title="Paper trading" description="Live token data is required before the simulator can place a virtual order."/><div className="empty-state">{marketState.message}<br/>Open Meme Market Scanner and refresh the cross-chain market feeds.</div></>;
  return <>
    <SectionHeading eyebrow="SIMULATE WITHOUT REAL FUNDS" title="Paper trading" description="Start with $100 in virtual funds. Choose a risk profile and let MemeAI evaluate cross-chain meme candidates and manage simulated positions." action={<Pill tone="purple"><span className="live-dot"/> SIMULATION ACTIVE</Pill>}/>
    <div className="paper-notice"><div><ShieldCheck size={18}/></div><span><b>Sandbox environment</b> All balances, orders and positions are simulated locally. No wallet, exchange or blockchain is connected.</span></div>
    <div className="paper-stat-grid"><div className="paper-stat"><span>PORTFOLIO VALUE</span><b>{money(portfolioValue)}</b><small>Virtual cash + open positions</small></div><div className="paper-stat"><span>AVAILABLE CASH</span><b>{money(cash)}</b><small>Unallocated virtual funds</small></div><div className="paper-stat"><span>NET SIMULATED P/L</span><b className={totalPnl >= 0 ? 'positive-text' : 'negative-text'}>{totalPnl >= 0 ? '+' : '-'}{money(Math.abs(totalPnl))}</b><small>Since demo reset</small></div><div className="paper-stat"><span>AUTO DEMO CYCLES</span><b>{String(autoCycles).padStart(2, '0')}</b><small>{isAutopilotRunning ? 'Autopilot running' : 'Live market inputs · virtual orders'}</small></div></div>
    <div className="paper-layout">
      <section className="panel order-panel"><div className="panel-header"><div><div className="eyebrow">PLACE A SIMULATED ORDER</div><h2>Order ticket</h2></div><Pill tone="green">VIRTUAL ONLY</Pill></div>
        <label className="field-label">SELECT TOKEN</label><div className="token-select"><TokenAvatar token={chosen}/><div><b>{chosen.name}</b><span>{chosen.symbol} · {money(chosen.price, chosen.price < .001 ? 6 : 4)}</span></div><select value={chosen.id} onChange={(event) => onSelectToken(tokens.find((token) => token.id === event.target.value))} aria-label="Select token">{tokens.map((token) => <option key={token.id} value={token.id}>{token.symbol} · {token.chainName || token.networkId}</option>)}</select><ChevronDown size={15}/></div>
        <label className="field-label">ORDER AMOUNT (USD)</label><div className="amount-input"><span>$</span><input type="number" min="1" max="100" value={amount} onChange={(event) => setAmount(event.target.value)}/><small>USD</small></div><div className="quick-amounts">{[10, 25, 50, 100].map((value) => <button className={Number(amount) === value ? 'selected' : ''} key={value} onClick={() => setAmount(String(value))}>${value}</button>)}</div>
        <div className="order-estimate"><span>Estimated token quantity</span><b>{Number(amount) > 0 ? (Number(amount) / chosen.price).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '0'} {chosen.symbol}</b></div>
        <div className="order-buttons"><button className="button-buy" onClick={() => onBuy(chosen, amount)}><ArrowUpRight size={16}/> Buy {chosen.symbol}</button><button className="button-sell" onClick={() => onSell(chosen)}><ArrowDownRight size={16}/> Sell position</button></div>
        <div className="order-limit"><ShieldCheck size={14}/> Prototype guardrail: $100 maximum per manual order.</div>
      </section>
      <section className="panel autopilot-panel"><div className="panel-header"><div><div className="eyebrow">ADAPTIVE AI PAPER AUTOPILOT</div><h2>Live-market bot</h2></div><button className="small-outline reset-demo-button" onClick={onResetDemo} disabled={isAutopilotRunning}>Reset $100 demo</button></div>
        <div className={`autopilot-status ${isAutopilotRunning ? 'autopilot-running' : ''}`}><div className="autopilot-pulse"><Radio size={18}/></div><div><b>{isAutopilotRunning ? 'Autopilot is running' : 'Bot is ready'}</b><span>{isAutopilotRunning ? 'Evaluates every fresh market snapshot, about once per minute' : 'Start the bot or run one test cycle'} · {aiStatus.connected ? `GPT brain · ${aiStatus.model}` : 'Local strategy brain'} · Virtual funds only</span></div></div>
        <div className="risk-mode-block">
          <label className="field-label">AUTONOMOUS TRADING MODE</label>
          <div className="risk-mode-options">
            <button type="button" className={`risk-mode-option ${riskMode === 'low' ? 'selected low-selected' : ''}`} onClick={() => onRiskModeChange('low')} disabled={isAutopilotRunning}>
              <b>Low Risk</b><span>Smaller positions · stricter filters</span>
            </button>
            <button type="button" className={`risk-mode-option ${riskMode === 'high' ? 'selected high-selected' : ''}`} onClick={() => onRiskModeChange('high')} disabled={isAutopilotRunning}>
              <b>High Risk / High Reward</b><span>Larger positions · wider swings · bigger targets</span>
            </button>
          </div>
          <small className="risk-mode-explainer">{riskMode === 'low' ? 'Max 8% per position · max 30% total exposure · 2 positions · 8% portfolio drawdown stop.' : '10–40% per position · max 90% total exposure · 4 positions · 22% stop-loss · +100% take-profit · AI avoids tiny green exits below +40% · trailing exit after +50% · 25% portfolio drawdown halt.'}</small>
        </div>
        <div className="autopilot-steps">
          <div className="cycle-step"><span>01</span><div><b>Hunter ranks live markets</b><small>Liquidity, volume, activity, buy/sell pressure and mode-adjusted volatility/momentum</small></div><Check size={15}/></div>
          <div className="cycle-step"><span>02</span><div><b>{aiStatus.connected ? 'GPT proposes BUY / SELL / HOLD' : 'Local strategy proposes BUY / SELL / HOLD'}</b><small>GPT adapts position size to the selected risk profile and evidence; Guardian enforces hard caps</small></div><Check size={15}/></div>
          <div className="cycle-step"><span>03</span><div><b>Guardian manages open positions</b><small>Hard stop, take-profit, trailing stop, momentum reversal and drawdown cap</small></div><Check size={15}/></div>
        </div>
        <div className="autopilot-controls"><button className={`button-primary full-width ${isAutopilotRunning ? 'button-stop' : ''}`} onClick={onToggleAutopilot}><Zap size={15}/> {isAutopilotRunning ? 'Stop autopilot' : 'Start autopilot'}</button><button className="button-secondary full-width" onClick={() => onDemoCycle()} disabled={isAutopilotRunning}><Activity size={15}/> Run one cycle</button></div>
        <p className="autopilot-disclaimer">{aiStatus.connected ? `The ${aiStatus.model} model proposes decisions using the supplied market snapshot. Guardian independently enforces hard limits; model output is not trusted to bypass them.` : 'The local strategy engine makes deterministic decisions until an OpenAI API key is connected in Settings.'} Market prices are provider snapshots, not tick-by-tick execution prices. All orders use virtual USD only; no wallet or real trades are connected.</p>
        {decisionLog.length > 0 && <div className="decision-log"><b>Latest strategy decision</b>{decisionLog.map((item, index) => <div className="decision-log-row" key={`${item.symbol}-${index}`}><span className={['PAPER BUY', 'AUTO SELL', 'SELECTED'].includes(item.outcome) ? 'decision-good' : 'decision-blocked'}>{item.outcome}</span><span>{item.symbol}{item.score !== null && item.score !== undefined ? ` · ${item.score}/100` : ''}</span><small>{item.reason}</small></div>)}</div>}
      </section>
    </div>
    <section className="panel positions-panel"><div className="panel-header"><div><div className="eyebrow">YOUR SIMULATED EXPOSURE</div><h2>Open positions <span className="count-badge">{positions.length}</span></h2></div></div>
      {positions.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>ASSET</th><th>QUANTITY</th><th>AVG. ENTRY</th><th>MARK VALUE</th><th>UNREALISED P/L</th><th/></tr></thead><tbody>{positions.map((position) => <tr key={position.id}><td><div className="token-cell"><TokenAvatar token={position}/><div><b>{position.name}</b><span>{position.symbol}</span></div></div></td><td className="mono">{position.quantity.toLocaleString('en-US', { maximumFractionDigits: 3 })}</td><td className="mono">{money(position.cost / position.quantity, position.price < .001 ? 6 : 4)}</td><td className="mono">{money(position.value)}</td><td className={position.pnl >= 0 ? 'positive-text' : 'negative-text'}>{position.pnl >= 0 ? '+' : '-'}{money(Math.abs(position.pnl))}</td><td><button className="small-outline" onClick={() => onSell(position)}>Close</button></td></tr>)}</tbody></table></div> : <div className="empty-state">No open positions yet. Place a paper order or run a demo cycle.</div>}
    </section>
    <section className="panel trades-panel"><div className="panel-header"><div><div className="eyebrow">EXECUTION HISTORY</div><h2>Recent simulated trades</h2></div><button className="text-button" onClick={() => setShowAllTrades((value) => !value)}>{showAllTrades ? 'Show recent' : 'View all'} <ArrowRight size={14}/></button></div>
      {trades.length ? <div className="activity-list trade-history">{trades.slice(0, showAllTrades ? 30 : 5).map((trade) => <ActivityRow trade={trade} key={trade.id}/>)}</div> : <div className="empty-state">Your order history will appear here once you place a simulated trade.</div>}
    </section>
  </>;
}

function ActivityRow({ trade }) {
  return <div className="activity-row"><div className={`activity-type ${trade.side === 'BUY' ? 'buy' : 'sell'}`}>{trade.side === 'BUY' ? <ArrowUpRight size={15}/> : <ArrowDownRight size={15}/>}</div><div className="activity-copy"><b>{trade.side} {trade.token.symbol}</b><span>{trade.source === 'AUTO' ? 'Demo engine' : 'Manual paper order'} · {trade.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div><div className="activity-amount"><b>{money(trade.amount)}</b><span>{trade.quantity.toLocaleString('en-US', { maximumFractionDigits: 3 })} units</span></div></div>;
}

function AgentsPage() {
  const agents = [
    { name: 'Hunter', subtitle: 'Opportunity discovery', icon: ScanSearch, color: 'violet', description: 'Designed to surface newly active tokens and unusual market movements from connected data providers.', tasks: ['Monitor new token launches', 'Rank unusual activity', 'Build a watchlist'], state: 'Interface ready' },
    { name: 'Analyst', subtitle: 'Token research', icon: Eye, color: 'blue', description: 'Designed to combine market, holder, liquidity and contract information into a structured research brief.', tasks: ['Review liquidity and holders', 'Check contract permissions', 'Summarise uncertainty'], state: 'Interface ready' },
    { name: 'Trader', subtitle: 'Strategy evaluation', icon: Zap, color: 'orange', description: 'Designed to evaluate whether an opportunity matches a user-defined strategy and prepare a paper order.', tasks: ['Apply strategy rules', 'Calculate order sizing', 'Record the decision'], state: 'Interface ready' },
    { name: 'Guardian', subtitle: 'Independent risk oversight', icon: ShieldCheck, color: 'green', description: 'Designed as a separate risk-control layer that can reject an order when a hard limit is breached.', tasks: ['Enforce position limits', 'Monitor daily loss limits', 'Support emergency stop'], state: 'Rule concept' }
  ];
  return <>
    <SectionHeading eyebrow="MULTI-AGENT WORKSPACE" title="Meet your AI team" description="Four specialised roles. One shared goal: better-informed crypto research." action={<Pill tone="yellow">ROLE CONCEPTS · NOT RUNNING AI</Pill>}/>
    <div className="agent-intro panel"><div className="agent-intro-mark"><BrainCircuit size={24}/></div><div><h2>One team. Different responsibilities.</h2><p>The production system will connect these roles to verified market data and a shared risk engine. In v0.1, this screen documents the planned responsibilities only.</p></div></div>
    <div className="agent-cards">{agents.map((agent, index) => { const Icon = agent.icon; return <div className="panel agent-card" key={agent.name}><div className="agent-card-top"><div className={`agent-icon large ${agent.color}`}><Icon size={22}/></div><span className="agent-index">0{index + 1}</span></div><div className="eyebrow">{agent.subtitle.toUpperCase()}</div><h2>{agent.name}</h2><p>{agent.description}</p><div className="agent-task-label">PLANNED RESPONSIBILITIES</div><ul>{agent.tasks.map((task) => <li key={task}><Check size={14}/>{task}</li>)}</ul><div className="agent-card-footer"><Pill tone="yellow">{agent.state}</Pill><span>Not connected</span></div></div>; })}</div>
    <div className="guardian-principle"><div><ShieldAlert size={18}/></div><p><b>Guardian principle</b> — in the full product, risk controls must be enforceable in code and independent from the AI agent making a trade recommendation. Guardian will not be allowed to override hard safety limits.</p></div>
  </>;
}

function SettingsPage({ notify, aiStatus, onAiStatusChange }) {
  const [toggles, setToggles] = useState({ alerts: true, guard: true, compact: false, anonymised: true });
  const [appInfo, setAppInfo] = useState({ version: APP_VERSION, isPackaged: false, updatesConfigured: false });
  const [updateState, setUpdateState] = useState({ status: 'idle', message: 'Updates are not connected yet.' });
  const [checking, setChecking] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingAiKey, setSavingAiKey] = useState(false);

  useEffect(() => {
    let unsubscribe = () => {};
    const desktop = window.memeaiDesktop;
    desktop?.getAiStatus?.().then(onAiStatusChange).catch(() => {});
    // Subscribe before reading the initial state so an early startup-check event is not missed.
    if (desktop?.onUpdateStatus) {
      unsubscribe = desktop.onUpdateStatus((payload) => {
        setUpdateState(payload);
        setChecking(['checking', 'available', 'downloading'].includes(payload.status));
      });
    }
    if (desktop?.getAppInfo) {
      desktop.getAppInfo().then((info) => setAppInfo((current) => ({ ...current, ...info }))).catch(() => {});
    }
    if (desktop?.getUpdateStatus) {
      desktop.getUpdateStatus().then((payload) => {
        if (payload?.status && payload.status !== 'not-checked') {
          setUpdateState(payload);
          setChecking(['checking', 'available', 'downloading'].includes(payload.status));
        }
      }).catch(() => {});
    }
    return () => unsubscribe();
  }, []);

  function toggle(key) { setToggles((previous) => ({ ...previous, [key]: !previous[key] })); }

  async function saveAiKey() {
    const desktop = window.memeaiDesktop;
    if (!desktop?.saveAiApiKey) return notify('Secure AI settings are available in the Windows desktop app.');
    setSavingAiKey(true);
    try {
      const result = await desktop.saveAiApiKey(apiKeyInput);
      if (!result?.ok) throw new Error(result?.message || 'Could not save the key.');
      onAiStatusChange(result.status);
      setApiKeyInput('');
      notify('OpenAI brain connected. MemeAI can now use GPT for chat and paper-trading decisions.');
    } catch (error) {
      notify(error.message || 'Could not save the API key.');
    } finally {
      setSavingAiKey(false);
    }
  }

  async function removeAiKey() {
    const result = await window.memeaiDesktop?.clearAiApiKey?.();
    if (result?.ok) {
      onAiStatusChange(result.status);
      notify('OpenAI API key removed from this device.');
    } else notify(result?.message || 'Could not remove the API key.');
  }

  async function checkForUpdates() {
    const desktop = window.memeaiDesktop;
    if (!desktop?.checkForUpdates) {
      setUpdateState({ status: 'unavailable', message: 'The updater is available only in the Windows desktop application.' });
      return;
    }
    setChecking(true);
    setUpdateState({ status: 'checking', message: 'Checking MemeAI update channel…' });
    try {
      const result = await desktop.checkForUpdates();
      if (!result?.ok) {
        setChecking(false);
        setUpdateState({ status: result?.status || 'error', message: result?.message || 'Could not check for updates.' });
      }
    } catch (error) {
      setChecking(false);
      setUpdateState({ status: 'error', message: error?.message || 'Could not check for updates.' });
    }
  }

  async function installUpdate() {
    try {
      const installed = await window.memeaiDesktop?.installUpdate?.();
      if (!installed) setUpdateState({ status: 'error', message: 'No downloaded update is ready. Check for updates again and wait for the download to finish.' });
    } catch (error) {
      setUpdateState({ status: 'error', message: error?.message || 'The update could not be installed.' });
    }
  }

  async function openReleasePage() {
    try {
      const opened = await window.memeaiDesktop?.openUpdateReleases?.();
      if (!opened) notify('The GitHub release page is not configured yet.');
    } catch (error) {
      notify(error?.message || 'Could not open the MemeAI release page.');
    }
  }

  const updateBusy = ['checking', 'available', 'downloading'].includes(updateState.status);
  const canCheckUpdates = Boolean(appInfo.isPackaged && appInfo.updatesConfigured && !updateBusy && updateState.status !== 'downloaded');
  const updateTone = ['downloaded', 'current'].includes(updateState.status) ? 'green' :
    ['error', 'not-configured', 'development', 'unavailable', 'unsupported', 'cancelled'].includes(updateState.status) ? 'yellow' : 'purple';

  return <>
    <SectionHeading eyebrow="PREFERENCES & ENVIRONMENT" title="Settings" description="Workspace preferences, build information and application updates." action={<Pill tone="purple">LOCAL ONLY</Pill>}/>
    <div className="settings-layout">
      <section className="panel settings-panel"><div className="panel-header"><div><div className="eyebrow">GENERAL</div><h2>Workspace preferences</h2></div></div>
        <SettingRow title="Desktop notifications" description="Show local notifications for simulated actions." checked={toggles.alerts} onChange={() => toggle('alerts')}/>
        <SettingRow title="Guardian rule reminders" description="Keep risk-limit notices visible in the paper trading area." checked={toggles.guard} onChange={() => toggle('guard')}/>
        <SettingRow title="Compact tables" description="Use denser rows in token and trade tables." checked={toggles.compact} onChange={() => toggle('compact')}/>
        <SettingRow title="Anonymised sample labels" description="Keep the prototype focused on USD-denominated demo values." checked={toggles.anonymised} onChange={() => toggle('anonymised')}/>
      </section>
      <div className="settings-right">
        <section className="panel build-info ai-connection-panel">
          <div className="eyebrow">MEMEAI AI BRAIN</div>
          <div className="build-logo"><div className="assistant-avatar"><BrainCircuit size={20}/></div><div><b>OpenAI model connection</b><span>{aiStatus.connected ? `${aiStatus.model} · Connected on this PC` : 'Not connected · Local strategy remains available'}</span></div></div>
          <div className="update-status-row"><Pill tone={aiStatus.connected ? 'green' : 'yellow'}>{aiStatus.connected ? 'GPT CONNECTED' : 'LOCAL MODE'}</Pill><span>Responses API</span></div>
          <label className="field-label" htmlFor="memeai-openai-key">OPENAI API KEY</label>
          <input id="memeai-openai-key" className="api-key-input" type="password" autoComplete="off" value={apiKeyInput} onChange={(event) => setApiKeyInput(event.target.value)} placeholder="Paste API key here" />
          <div className="update-actions"><button className="button-primary" onClick={saveAiKey} disabled={savingAiKey || !apiKeyInput.trim()}>{savingAiKey ? 'Verifying & saving…' : 'Verify & connect GPT'}</button>{aiStatus.connected && <button className="button-secondary" onClick={removeAiKey}>Disconnect</button>}</div>
          <p className="update-footnote">The key is encrypted with Windows secure storage and kept outside the project folder. Never put it in GitHub or send it in chat. The API is billed separately from ChatGPT; eligible Pro subscribers may be able to claim API credits in their API account.</p>
          {!aiStatus.secureStorageAvailable && <p className="yellow-text">Windows secure credential storage is unavailable. MemeAI will not save the key as plain text.</p>}
        </section>
        <section className="panel build-info update-panel">
          <div className="eyebrow">MEMEAI UPDATER</div>
          <div className="build-logo"><BrandMark small/><div><b>MemeAI Desktop</b><span>Version {appInfo.version || APP_VERSION} · Founder prototype</span></div></div>
          <div className="update-status-row">
            <Pill tone={updateTone}>{updateState.status === 'idle' || updateState.status === 'not-checked' ? 'NOT CHECKED' : updateState.status.toUpperCase()}</Pill>
            <span>{appInfo.isPackaged ? 'Installed application' : 'Developer copy'}</span>
          </div>
          {appInfo.updateRepository && <div className="update-channel-label">Release channel: <b>{appInfo.updateRepository}</b></div>}
          <p className="update-message">{updateState.message || (appInfo.isPackaged
            ? (appInfo.updatesConfigured ? 'MemeAI can check its public GitHub release channel.' : 'The release channel has not been connected yet.')
            : 'This copy is running from the project folder. It cannot update its own files. Publish the first GitHub release, install the Windows setup once, and future updates will work here.')}</p>
          {updateState.status === 'downloading' && <div className="update-progress-wrap" aria-label={`Update download ${Math.round(updateState.percent || 0)} percent`}><div className="update-progress-track"><div className="update-progress-fill" style={{ width: `${Math.min(100, Math.max(0, updateState.percent || 0))}%` }}/></div><span>{Math.round(updateState.percent || 0)}%</span></div>}
          <div className="update-actions">
            <button className="button-primary" onClick={checkForUpdates} disabled={!canCheckUpdates || checking}><RefreshCw size={15} className={checking ? 'spin-icon' : ''}/>{checking ? 'Checking…' : 'Check for updates'}</button>
            {updateState.status === 'downloaded' && <button className="button-secondary" onClick={installUpdate}><RefreshCw size={15}/> Restart & install</button>}
            {appInfo.releaseUrl && <button className="button-secondary" onClick={openReleasePage}>View releases <ExternalLink size={14}/></button>}
          </div>
          {!appInfo.isPackaged && <div className="update-footnote">One-time setup: create the public GitHub repository, run PUBLISH-TO-GITHUB.bat, wait for the Windows release to build, then install its setup file. After that, use this panel for every update.</div>}
          {appInfo.isPackaged && appInfo.updatesConfigured && <div className="update-footnote">MemeAI checks for updates at startup and when you select Check for updates. New versions download in the background; select Restart & install when ready.</div>}
        </section>
        <section className="panel build-info"><div className="eyebrow">BUILD INFORMATION</div><div className="build-info-line"><span>Application</span><b>Windows desktop</b></div><div className="build-info-line"><span>Environment</span><b>{appInfo.isPackaged ? 'Installed app' : 'Local development'}</b></div><div className="build-info-line"><span>Market data</span><b className="yellow-text">GeckoTerminal · DexScreener</b></div><div className="build-info-line"><span>AI provider</span><b className={aiStatus.connected ? 'positive-text' : 'yellow-text'}>{aiStatus.connected ? aiStatus.model : 'Local knowledge only'}</b></div></section>
        <section className="panel security-card"><div className="security-icon"><LockKeyhole size={18}/></div><h3>Security first</h3><p>No wallet integration is present. The OpenAI API key is stored separately using Windows secure storage; never paste seed phrases or wallet private keys into MemeAI.</p></section>
      </div>
    </div>
  </>;
}
function SettingRow({ title, description, checked, onChange }) {
  return <div className="setting-row"><div><b>{title}</b><span>{description}</span></div><button className={`toggle ${checked ? 'on' : ''}`} onClick={onChange} aria-pressed={checked}><i/></button></div>;
}

export default App;
