// Curated, local reference pack for the MemeAI Assistant prototype.
// This is not a live news feed or a market-price feed. Roadmap facts below
// were reviewed on 8 December 2026 and should be refreshed as sources change.

export const KNOWLEDGE_REVIEWED_ON = '8 December 2026';

export const knowledgeSources = {
  solanaUpgrades: {
    title: 'Solana network upgrades',
    publisher: 'Solana',
    url: 'https://solana.com/upgrades'
  },
  solanaChangelog: {
    title: 'Solana developer changelog',
    publisher: 'Solana',
    url: 'https://solana.com/Changelog'
  },
  ethereumRoadmap: {
    title: 'Ethereum roadmap',
    publisher: 'ethereum.org',
    url: 'https://ethereum.org/roadmap/'
  },
  glamsterdam: {
    title: 'Glamsterdam upgrade',
    publisher: 'ethereum.org',
    url: 'https://ethereum.org/roadmap/glamsterdam/'
  },
  ethereumPriorities: {
    title: 'Ethereum Foundation: 2026 protocol priorities',
    publisher: 'Ethereum Foundation',
    url: 'https://blog.ethereum.org/2026/09/07/protocol-priorities'
  },
  bitcoinDev: {
    title: 'Bitcoin developer documentation',
    publisher: 'Bitcoin developer guide',
    url: 'https://developer.bitcoin.org/'
  }
};

const entries = [
  {
    id: 'solana-roadmap',
    title: 'Solana: current network development',
    keywords: ['solana', 'firedancer', 'agave', 'sbpf', 'transaction v1', 'solana 1.0', 'solana 2.0', 'solana 3.0', 'solana upgrade', 'solana roadmap'],
    answer: 'Solana’s official upgrade tracker currently lists Solana 1.0 as shipped in November 2026, with Agave v4.4.1 and Firedancer v26.10.8 among the supported clients. The tracker lists deeper CPI nesting as live on mainnet and account-data direct mapping as pending activation. It lists Solana 2.0 as expected in December 2026, including a planned increase from 64 to 96 accounts for v1 transactions; that item is still shown as in development. Solana 3.0 is listed as expected in February 2027, with the 128-account proposal also in development. Planned dates and feature status can change, so check the live upgrade tracker before relying on them.',
    sources: ['solanaUpgrades', 'solanaChangelog']
  },
  {
    id: 'ethereum-roadmap',
    title: 'Ethereum: current roadmap',
    keywords: ['ethereum', 'eth', 'glamsterdam', 'hegota', 'eip', 'account abstraction', 'peer das', 'peerdas', 'ethereum roadmap'],
    answer: 'Ethereum’s roadmap is focused on scaling, usability and strengthening the base layer. As of the ethereum.org page updated 2 December 2026, Glamsterdam is in testnet testing and does not yet have a confirmed mainnet date. Its described goals include enshrined proposer-builder separation and block-level access lists to support better scaling and more predictable execution. The page lists a Hoodi testnet milestone for 15 December 2026. Hegotá is shown as a later upgrade with an expected Q2 2027 timeframe, but its scope is not final. These are development plans, not guarantees or direct ETH price signals.',
    sources: ['glamsterdam', 'ethereumRoadmap', 'ethereumPriorities']
  },
  {
    id: 'bitcoin-basics',
    title: 'Bitcoin: what it is and what drives it',
    keywords: ['bitcoin', 'btc', 'halving', 'proof of work', 'pow', 'satoshi', 'bitcoin supply'],
    answer: 'Bitcoin is a decentralised peer-to-peer monetary network. Transactions are recorded in a public ledger and miners compete under proof of work to add blocks. Its issuance schedule is programmed to reduce the block subsidy over time through halvings, but a limited supply does not guarantee a higher market price. Bitcoin’s price can still be affected by liquidity, demand, macroeconomic conditions, regulation, leverage, custody risks and market sentiment. For technical details, use the Bitcoin developer documentation; for market claims, MemeAI will need current sourced data.',
    sources: ['bitcoinDev']
  },
  {
    id: 'stablecoins',
    title: 'Stablecoins and their risks',
    keywords: ['stablecoin', 'stablecoins', 'usdc', 'usdt', 'peg', 'depeg', 'dollar token'],
    answer: 'Stablecoins are crypto-assets designed to track a reference value, often a currency such as the US dollar. They are used for trading, transfers, settlement and DeFi collateral. “Stable” is a design goal, not a guarantee: users should examine the issuer, reserve assets, redemption terms, custody, legal structure, smart-contract controls and the possibility of a depeg or frozen address. Stablecoins can also carry network, bridge and counterparty risk.',
    sources: []
  },
  {
    id: 'defi',
    title: 'DeFi basics',
    keywords: ['defi', 'decentralized finance', 'dex', 'amm', 'yield farming', 'lending protocol', 'liquidity pool'],
    answer: 'Decentralised finance (DeFi) uses smart contracts for activities such as swapping, lending, borrowing and providing liquidity. A decentralised exchange may use an automated market maker pool rather than a traditional order book. Key risks include smart-contract bugs, oracle failures, admin-key compromise, liquidation, bridge exploits, liquidity loss and economic designs that fail under stress. High advertised yields should be treated as a risk signal to investigate, not proof of a sustainable return.',
    sources: []
  },
  {
    id: 'memecoin-risk',
    title: 'Memecoin risk assessment',
    keywords: ['memecoin', 'meme coin', 'rug', 'rugpull', 'rug pull', 'scam', 'honeypot', 'safe token', 'is it safe', 'token risk'],
    answer: 'A memecoin can be highly speculative and may have little or no underlying cash flow or utility. A serious review should examine: liquidity depth and who controls it; holder concentration and linked wallets; mint, freeze and upgrade authorities; contract behaviour; creator allocations and vesting; volume quality; buy/sell taxes; holders’ ability to sell; and signs of wash trading or coordinated promotion. No checklist can prove a token is safe. A token can pass basic checks and still collapse, and on-chain data can be incomplete or misleading.',
    sources: ['solanaUpgrades']
  },
  {
    id: 'liquidity',
    title: 'Liquidity and slippage',
    keywords: ['liquidity', 'slippage', 'price impact', 'depth', 'spread', 'order size'],
    answer: 'Liquidity describes how much can be bought or sold without moving the price too much. Slippage is the difference between the expected price and the actual execution price. Price impact tends to increase when an order is large relative to available pool depth. For a realistic trade estimate, check pool reserves, route, fees, network conditions and the actual quote immediately before execution. A displayed last-traded price is not necessarily an executable price.',
    sources: []
  },
  {
    id: 'wallet-security',
    title: 'Wallet and key security',
    keywords: ['wallet', 'seed phrase', 'private key', 'hardware wallet', 'custody', 'sign transaction', 'wallet security'],
    answer: 'A wallet controls cryptographic keys; it does not literally store coins. A seed phrase or private key can give control over the assets associated with it. Never paste a seed phrase or private key into MemeAI, a website, chat or support conversation. Verify transaction details and the destination, use a separate wallet for experiments, revoke unnecessary token approvals where supported, and consider a hardware wallet for valuable holdings. A transaction signature can authorise more than a simple transfer, so inspect what is being signed.',
    sources: []
  },
  {
    id: 'tokenomics',
    title: 'Tokenomics',
    keywords: ['tokenomics', 'token supply', 'circulating supply', 'fully diluted', 'fdv', 'market cap', 'vesting', 'unlock', 'emission'],
    answer: 'Tokenomics describes a token’s supply, distribution and incentives. Useful fields include circulating supply, total and maximum supply, market capitalisation, fully diluted valuation (FDV), insider allocations, vesting schedules, unlock dates, emissions and token utility. Market cap is price multiplied by circulating supply; FDV usually uses a broader supply figure. Neither tells you whether a token is fairly valued. Large unlocks or concentrated ownership can create selling pressure, but the effect depends on who receives the tokens and market liquidity.',
    sources: []
  },
  {
    id: 'staking',
    title: 'Staking and validator risk',
    keywords: ['staking', 'validator', 'delegation', 'slashing', 'unstaking', 'liquid staking'],
    answer: 'Staking generally means committing or delegating assets to help secure a proof-of-stake network. Rewards are variable and are not risk-free interest. Risks can include validator downtime, slashing where applicable, lock-up or unbonding periods, liquid-staking token depegs, smart-contract failures and changes to network rules. Compare the actual validator or provider, fee structure, withdrawal conditions and source of rewards rather than relying only on the advertised percentage.',
    sources: []
  },
  {
    id: 'layer-two',
    title: 'Layer 2 networks and scaling',
    keywords: ['layer 2', 'layer-two', 'l2', 'rollup', 'optimistic rollup', 'zk rollup', 'bridging', 'bridge'],
    answer: 'Layer 2 systems aim to process activity away from a base layer while using it for some form of settlement or security. Different designs make different trade-offs around proofs, data availability, sequencer control, exit delays and decentralisation. Bridging adds extra risk because users rely on bridge contracts, validators or messaging systems. Do not assume every L2 inherits all the security properties of its underlying L1 in the same way.',
    sources: ['ethereumRoadmap']
  },
  {
    id: 'rwa',
    title: 'Real-world asset tokenisation',
    keywords: ['rwa', 'real world assets', 'tokenization', 'tokenisation', 'tokenized treasuries', 'tokenised treasuries'],
    answer: 'Real-world asset tokenisation represents claims or interests connected to off-chain assets—such as funds, bonds, commodities or property—using blockchain tokens. The key questions are legal enforceability, the identity and obligations of the issuer or custodian, redemption rights, valuation, transfer restrictions and the quality of off-chain records. Putting a representation on-chain does not automatically make the underlying asset decentralised, liquid or legally protected.',
    sources: []
  },
  {
    id: 'future-themes',
    title: 'What could shape crypto next?',
    keywords: ['future', 'next years', 'next year', '2027', 'outlook', 'trends', 'what is next', 'what comes next', 'future of crypto', 'crypto future'],
    answer: 'No one can reliably know which crypto assets will win or what prices will do. More useful than a price prediction is tracking themes with evidence behind them. Current development roadmaps point to continued work on scaling and throughput, simpler wallet and account experiences, interoperability, security and resilience. Other areas worth monitoring—but not treating as guaranteed winners—include stablecoin payments, tokenised real-world assets, privacy technologies, zero-knowledge proofs and AI-related infrastructure. For each theme, ask: is there real usage, repeat demand, credible developers, sustainable economics, transparent governance and evidence beyond marketing? For 2026–2027 protocol developments, compare the official Solana and Ethereum roadmaps linked here.',
    sources: ['solanaUpgrades', 'solanaChangelog', 'ethereumRoadmap', 'ethereumPriorities']
  },
  {
    id: 'ai-crypto',
    title: 'AI and crypto',
    keywords: ['ai crypto', 'crypto ai', 'artificial intelligence', 'agent', 'agents', 'autonomous trading', 'ai trading'],
    answer: 'AI can help organise research, summarise documentation, detect unusual activity and test rule-based strategies. It can also hallucinate, overfit to past data, misunderstand token identities or act on manipulated feeds. Crypto “AI agent” projects should be assessed by what the software actually does, which permissions it needs, whether its actions are auditable and whether users can limit or stop it. An AI-generated trading signal is not proof of an edge. Live execution needs deterministic risk checks outside the language model.',
    sources: []
  },
  {
    id: 'market-data',
    title: 'Live market information and limits',
    keywords: ['price now', 'current price', 'today price', 'market today', 'what is happening today', 'current market', 'live price', 'latest news', 'news today'],
    answer: 'The Token Scanner in this MemeAI build has periodic GeckoTerminal PumpSwap pool snapshots for graduated Pump.fun tokens, including price, liquidity, volume and transaction summaries. Those are provider snapshots, not tick-by-tick quotes, and the feed does not cover every ungraduated bonding-curve launch. The local offline knowledge pack itself is not a live news feed and cannot verify current holders, contract permissions or breaking news. When the OpenAI brain is connected, the assistant can use web search for current research and should cite its sources.',
    sources: ['solanaChangelog', 'ethereumRoadmap']
  }
];

const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9$.-]+/g, ' ').trim();

export function answerFromKnowledge(question) {
  const query = normalize(question);
  const queryWords = new Set(query.split(/\s+/).filter((word) => word.length > 2));

  const ranked = entries.map((entry) => {
    const keywords = entry.keywords.map(normalize);
    let score = 0;
    for (const keyword of keywords) {
      if (query.includes(keyword)) score += keyword.includes(' ') ? 4 : 2;
      else if (keyword.split(' ').length === 1 && queryWords.has(keyword)) score += 1;
    }
    return { entry, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);

  if (!ranked.length) {
    return {
      text: 'I have a local crypto knowledge pack covering Bitcoin, Ethereum, Solana, DeFi, stablecoins, wallets, tokenomics, memecoin risks, trading mechanics and emerging themes. Try asking about one of those topics. I do not have a connected language model or live market feed yet, so I will not invent current prices, breaking news or a prediction.',
      sources: []
    };
  }

  const best = ranked[0].entry;
  const second = ranked[1];
  let text = best.answer;
  if (second && second.score >= 3 && second.entry.id !== best.id) {
    text += `\n\nRelated context — ${second.entry.title}: ${second.entry.answer}`;
  }
  return { text, sources: [...new Set([...(best.sources || []), ...(second && second.score >= 3 ? second.entry.sources || [] : [])])] };
}
