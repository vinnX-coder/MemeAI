# MemeAI v0.2.2 — Cross-chain discovery and High Risk / High Reward tuning

MemeAI is a Windows desktop prototype built with Electron, React and Vite. It combines GeckoTerminal global new/trending DEX pools with DexScreener token profiles, boosts and pair market data. The paper-trading simulator offers Low Risk and High Risk profiles, automatic position exits, variable position sizing, and an optional OpenAI model connection.

## What's new in v0.2.1

- High Risk / High Reward sizing is now 10–40% of marked equity per position, with a 90% total exposure cap. If GPT proposes a micro-allocation, Guardian raises it to the profile's 10% minimum; if the setup does not justify the minimum, GPT should choose HOLD.
- High Risk upside management now targets +100%, activates trailing protection after a +50% observed gain, and prevents AI-only closes of green positions below +40%. Guardian's independent stop-loss, momentum-reversal, liquidity-shock and trailing exits still override this hold preference.
- High Risk downside limits: 22% position stop-loss and 25% portfolio drawdown halt. These are aggressive paper-simulation settings and can still produce substantial losses.

## What's new in v0.2.0

- Cross-chain scanner replaces the PumpSwap-only market feed. Tokens are keyed by both chain and address, and the scanner supports chain, meme-candidate and market-signal filters.
- The paper strategy now blocks entries marked `Unclassified` by the local meme-relevance heuristic. The connected GPT model is instructed to prefer classified meme candidates and never override Guardian blockers.
- **Low Risk mode:** minimum liquidity $15,000, minimum 24h volume $4,000 and 35 transactions; maximum 2 positions; maximum 8% of marked equity per position; maximum 30% total exposure; 7% stop-loss; 13% take-profit; 8% drawdown halt.
- **Original High Risk mode:** minimum liquidity $4,000, minimum 24h volume $1,000 and 10 transactions; maximum 4 positions; maximum 30% of marked equity per position; maximum 85% total exposure; 20% stop-loss; 60% take-profit target; 25% trailing-stop activation with a 16% pullback; 22% portfolio drawdown halt. These settings were made more aggressive in v0.2.1.
- Variable order sizing: the local strategy allocates more to higher-scoring opportunities; when GPT is connected, it may suggest a percentage of portfolio equity. Guardian clamps the suggestion to the active profile caps and blocks orders below $3.
- Automatic exits: hard stop-loss, take-profit, trailing stop after an observed gain, 1h momentum reversal with hourly sell pressure, and a sharp pool-liquidity shock.
- Open positions get direct pool refreshes when they fall out of the top/new-pool lists. This fixes frozen marks that previously prevented exit conditions from triggering. If the provider cannot return a fresh price, MemeAI will not fake an exit price.
- The model may suggest BUY, SELL or HOLD. An AI suggestion cannot override Guardian's hard risk rules, and a model call failure falls back to the local strategy.
- MemeAI Assistant can use OpenAI's Responses API and web search for current research when the user connects an API key in Settings. Web citations are shown under answers when the API returns them.

## Cross-chain market discovery

- GeckoTerminal global new-pool and trending-pool endpoints provide discovery across networks that GeckoTerminal currently supports.
- DexScreener latest token profiles, latest/top boosts and batch token-pair endpoints add cross-chain discovery metadata and price/liquidity/volume/transaction snapshots.
- Each row carries its chain, DEX/source, token address, discovery source(s), market metrics and a provider link. Token IDs include the chain to prevent address collisions between networks.
- The scanner supports chain filtering and a heuristic `Meme candidate` filter. The meme classification is based on available names, symbols, descriptions and profile hints; it can produce false positives and false negatives. The AI sees the classification and must not buy unclassified assets.
- This is broad discovery, not a literal guarantee of every memecoin on every chain. Indexing gaps, rate limits, newly created pools, private/unsupported networks and launchpad bonding curves can prevent a token from appearing. Direct Pump.fun bonding-curve WebSocket streaming is a separate integration and is not included in this release.
- GeckoTerminal's public API is beta, cached and rate-limited. The free public endpoint is approximately 10 calls/minute; MemeAI refreshes around once every 65 seconds and uses limited extra calls to refresh held positions. DexScreener has separate endpoint-specific limits.
- Market data is a periodic provider snapshot, not tick-by-tick execution data. Sudden moves between refreshes can be missed. Simulated exits are evaluated at the next available snapshot and may differ materially from a real executable price.
- This is not a token safety audit. The current feed does not independently verify contract source, mint/freeze authorities, holder concentration, bundled wallets, developer wallets, or actual sellability.

## Paper trading and risk modes

- Current High Risk settings (v0.2.1): 10–40% per position, 90% maximum total exposure, 22% stop-loss, +100% take-profit, trailing protection after +50% peak gain with a 20% pullback, +40% minimum AI-only green exit and a 25% portfolio drawdown halt. These are deliberately aggressive simulation limits, not expected returns.
- The paper account starts with $100 virtual USD. No wallet, seed phrase, private key, exchange or blockchain transaction is connected.
- Low Risk and High Risk / High Reward are simulation presets, not guarantees that capital will be preserved. High mode intentionally permits materially larger positions, wider stop levels, higher exposure and larger drawdowns. The virtual account may lose a substantial portion of its value.
- The local fallback strategy is a deterministic scoring/rule engine, not a trained predictive model.
- With OpenAI connected, the configured model proposes BUY/SELL/HOLD and a portfolio allocation percentage. Guardian verifies that any BUY passes the active profile and clamps the size. It also executes independent hard exits regardless of the model's opinion.
- A stop-loss cannot guarantee a maximum loss in real markets. Snapshot delay, slippage, liquidity gaps and failed routes are not fully modelled in this paper simulator.
- Do not use simulated results as proof of live trading profitability.

## Connect the OpenAI brain (optional, local founder prototype)

1. Open Settings → MemeAI AI Brain.
2. Create an OpenAI API key from your API platform account.
3. Paste it into the password field and select **Connect GPT brain**.
4. MemeAI stores the key encrypted using the operating system's secure storage. It is not written into the project source or Git repository.
5. The default model is `gpt-6.2-sol`. The chat assistant can use web search for current research and displays returned source links; the paper trader receives the current market/position snapshot (including 1h and 24h signals) and proposes a single BUY/SELL/HOLD decision. The model may suggest a smaller position size when conviction/evidence is weaker, but Guardian enforces the active profile minimum and maximum. In High Risk mode, GPT should HOLD rather than propose a tiny BUY.
6. Remove the key with **Disconnect**.

**Billing:** ChatGPT and API usage are separate. Eligible ChatGPT Pro subscribers may be able to claim API credits, but the benefit must be activated for an API organization and is subject to eligibility and API limits. Check the current API billing/credit page before using the model. This prototype does not impose a hard monthly API spend cap; configure one in the API account before running frequent AI cycles.

**Security scope:** This local founder build encrypts the key at rest with Windows secure storage and calls the API from Electron's main process. It is not an appropriate multi-user production key architecture. Before public distribution, route model calls through a MemeAI backend with per-user authentication, rate limits, usage controls and server-side secrets. Never commit an API key or include one in a release.

## Automated paper-trading controls

1. Wait until Meme Market Scanner shows `LIVE DATA` and inspect the supported networks returned by the providers.
2. Open Paper Trading. The simulator begins with $100 virtual cash.
3. Select Low Risk or High Risk while the bot is stopped.
4. If an OpenAI API key is connected, the model can propose BUY/SELL/HOLD. Otherwise the local strategy runs.
5. Click `Start autopilot`. MemeAI evaluates meme candidates that pass the metadata classification and active risk profile, refreshes market data about every 65 seconds, and records BUY/SELL/HOLD decisions.
6. Review the decision log for the model/rule reason, rejected tokens, and Guardian checks.
7. Click `Stop autopilot` to stop new automated decisions. Open positions remain open and can be manually closed.
8. `Reset $100 demo` resets cash, positions, history and cycle count. It does not affect API usage already incurred.

## Development requirements

- Windows 10/11 64-bit
- Node.js 22 LTS or newer
- Internet connection to install npm dependencies and load market data

## Run the developer copy

1. Extract the project to a normal folder, for example `C:\MemeAI`.
2. Install Node.js from <https://nodejs.org/> if needed.
3. Run `START-MEMEAI.bat`.
4. First launch installs dependencies; later launches reuse them.

The developer copy cannot install its own updates. In-app updates work only in the packaged and installed Windows build.

## Tests

Run `npm test` to execute market-feed, encrypted AI config, dynamic allocation and exit-rule tests. Coverage includes cross-chain GeckoTerminal pool mapping, DexScreener profile/pair mapping, chain-qualified token IDs, meme-candidate heuristics, held-position refresh, risk caps, variable model-selected position sizes, stop-loss, trailing-stop, momentum reversal, liquidity shock and HOLD decisions.

## GitHub Releases updater

The updater is configured for the public repository `vinnX-coder/MemeAI` but the repository still needs to be created and the project pushed. Do not commit API keys, `.env` files, signing certificates or personal data.

When a public repository exists, push the source and a matching `vX.Y.Z` tag. The GitHub Actions workflow builds the Windows NSIS installer and publishes a release containing the installer and `latest.yml`. The user must install the packaged Windows version once before in-app updates work.


## In-app updater improvements in v0.2.2

- Settings subscribes to updater events before loading the current updater state, so startup update checks are visible even if Settings is opened after launch.
- The update panel displays the installed/developer build state, GitHub release link, background download progress, and a Restart & install action only after the update has completed downloading.
- The developer copy clearly explains why it cannot self-update. The first public GitHub release must be installed with its Windows setup file once.
- The updater now installs only after the user chooses Restart & install; quitting MemeAI does not silently apply a pending update.
- The updater reports useful errors and retains the latest status in the Electron main process so the Settings screen can recover it.

## One-time public GitHub release setup

The repository `vinnX-coder/MemeAI` must exist and be public before publishing. Open <https://github.com/new>, create a public repository named `MemeAI` under the `vinnX-coder` account, and do not add a README, license or `.gitignore` at creation. Then install Git for Windows if needed, extract this project, and double-click `PUBLISH-TO-GITHUB.bat`. Sign in to GitHub if Git Credential Manager prompts. The script commits and pushes the source and the `v0.2.2` tag; GitHub Actions then builds and publishes the first Windows release. Download `MemeAI Setup 0.2.2.exe` from that release and install it.

After this one-time installation, use Settings → MemeAI Updater → Check for updates. The app downloads newer releases in the background and enables Restart & install when ready. The GitHub repository was checked during preparation and returned 404, so it still needs to be created by the account owner before the publish script can succeed.
