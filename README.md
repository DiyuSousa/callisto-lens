# CALLISTO LENS · What could your Solana wallet sell for?

A wallet can display a price even when a sale of your entire position would return less. Callisto Lens compares market data with size-specific USDC quotes, shows which positions were actually covered and highlights the largest percentage shortfall. Explore in English or Brazilian Portuguese, with USD or BRL display. Read-only, with optional address import from Phantom, Backpack or Solflare.

[Open Callisto Lens](https://exitcheck-solana.goodlymyna17.chatgpt.site/?v=27) · [Try the demo](https://exitcheck-solana.goodlymyna17.chatgpt.site/?v=27&demo=1) · [Watch the captioned walkthrough](docs/Callisto-Lens.mp4) · [Calculation guide](dist/methodology.html) · [CoinGecko API](https://www.coingecko.com/en/api/)

<img src="docs/start.jpg" alt="Try the demo" width="210"> <img src="docs/overview.jpg" alt="Comparable value and sale quotes" width="210"> <img src="docs/positions.jpg" alt="Inspect coverage by holding" width="210"> <img src="docs/quote.jpg" alt="Compare sale sizes" width="210">

## Try it in a minute

1. Open Wallet and choose Explore demo wallet. The demo uses sample balances of 1 SOL and 10,000 JUP. Prices and quotes are requested from providers and may differ from the recorded walkthrough.
2. Check estimated proceeds, coverage and the asset with the largest percentage gap. Select a position to compare 25%, 50% and 100% quotes against the same quantity at market price.
3. Check the source, update time and available volume data. The 24-hour price effect holds current quantities fixed. It cannot reconstruct deposits, trades or actual portfolio returns.
4. Explore Scan for a purchase and resale check, Markets for broader context and Alerts for observed changes. Use a public address to try local history and unsigned simulation.

## Wallet diagnosis
The landing page compares market value and estimated gross USDC proceeds for identical eligible positions. The broader market balance can include frozen or unquoted assets. The demo uses sample balances with live provider requests. Price and quote observations expire from the comparison after two minutes. Select a row for the fraction breakdown.

Callisto Score is an experimental market-value-weighted average. Per position deduct up to 70 points for a shortfall of 10% and up to 30 points for size reaching 5% of observed pair liquidity, linearly capped. USDC and missing pool data are unscored. This does not predict execution or measure safety.

Favorites use local storage. Manual saves and optional automatic saves for completed favorite analyses retain up to 30 readings per address, including account identifiers and amounts, on this browser only. Yesterday uses local calendar days. Recovery changes require matching accounts, sizes and price sources. Liquidity changes require matching pairs. Alerts in this dashboard depend on active observations. Use CSV export to keep a copy. Comparisons between favorites use their saved observations, which can have different timestamps. Daily and weekly changes require prior readings. Visible wallet and alert views attempt price and pool updates every minute, refreshing up to eight older full-sale quotes, prioritizing the selected position and larger priced holdings. Use the refresh arrow to reload balances. Provider errors and stale quotes can reduce coverage.

## Verification

Run from the repository root with Node 18+ and Python 3.

```sh
for file in dist/*.js; do node --check "$file" || exit 1; done
for suite in *test.cjs; do node "$suite" || exit 1; done
python3 -m http.server 8765 --directory dist
```

Open http://localhost:8765/ and follow the walkthrough above. Tests include synthetic portfolios of 1, 30, 250 and 1,000 positions, partial data, expired observations, pricing, history, liquidity and route calculations. Synthetic tests do not measure live API capacity. Only serve the dist directory. The optional Chrome extension is separate.

## Before buying

Choose SOL, JUP or another Solana mint (other than the USDC settlement asset). Enter a BRL or USD budget. CoinGecko supplies the USDC conversion. Each provider quotes USDC into the token and the exact quoted raw token amount back into USDC. Jupiter Swap v2 order without a taker and Raydium compute/swap-base-in are used for public pricing only. There is no transaction signing or execution. The higher gross return among complete pairs is highlighted. Routes can overlap. The first quote never executes, so the second does not account for its effect on pool balances. Results can become stale immediately. The app flags quotes after one minute. Quotes do not include withdrawal, cash conversion, tax or network expenses.

RugCheck supplies mint and freeze authorities, selected transfer-related warnings and the share of the top ten token accounts. These accounts can include custodians, pools and vaults. Missing data stays unavailable. Wrapped SOL concentration is suppressed. No account-specific transferability check is possible here. Quotes and authority flags are not safety certifications.

Optional monitoring polls pool liquidity in USD every minute while the tab is visible. It retains up to 61 observations in memory, restarting on pool changes and new analyses. For independent desktop alerts see the optional Chrome extension below. Public providers see the requested mints. Jupiter and Raydium also receive token quantities, never wallet credentials.

## Setup

From this folder run `python3 -m http.server 8765 --directory dist`, then visit http://localhost:8765. Run `node test.cjs` with Node 18+ for model checks. Deploy dist/ to any static host. No build, SDK or private keys required. The example mode uses three fictional assets and a fixed 5 BRL/USD. Market mode requires internet access. Choose Model a sale, select SOL, JUP, USDC or paste a mint, then click Check market. Currency sets the denomination of the entered value and results. With token input, changing currency leaves the quantity unchanged.

## How CoinGecko API is used

Wallet compares market and quoted value for the same eligible holdings. CoinGecko supplies the primary USD reference and USDC conversion, volume and 24-hour context. When available, the price effect holds quantities fixed. Alternative sources appear by name. Never infer a zero price from an API failure.

In the recorded example, 1 SOL and 10,000 JUP were worth $1,866.34 at reference prices. The two quotes totaled $1,846.78 after conversion, a $19.56 shortfall. JUP contributed $19.52. Repeating the demo requests fresh data. The recorded score of 90 is an example, not a target or a price forecast.


CoinGecko simple/price supplies SOL/USD and SOL/BRL for the cross-rate and USD prices for curated assets. For custom mints we request simple/token_price/solana and use the pool price when unavailable. CoinGecko Onchain or GeckoTerminal supply Solana pool reserves. DEX Screener is a last fallback for pool liquidity with independent CoinGecko pricing. Fetched time is browser time, not the last trade time. Public API limits, network restrictions and unsupported assets may prevent a result. No example values are silently substituted. Data provided by [CoinGecko](https://www.coingecko.com/en/api).

## How Solana is used

The read-only wallet view imports an address on request or accepts a pasted public key. The app checks SOL and token accounts through Solana RPC and Jupiter. The sample uses fixed quantities and requests market data without a wallet. Jupiter and Raydium provide size-specific quotes. The optional simulation requests an unsigned transaction and calls simulateTransaction with signature verification disabled. It does not broadcast a transaction.


The app validates 32-byte base58 addresses and selects the largest reported USD liquidity among usable pools returned for a Solana mint. Links open the mint on Solscan and the selected pool on GeckoTerminal. The browser sends public mint addresses to data providers. In the single-sale model amounts stay client-side.

## Assumptions

For total USD pool value D, use two reserves worth R=D/2 at reference price. With position value A, fee f, net V=A(1-f), and aggregate prior sale P=nA, proceeds equal R²/(R+P(1-f)) × V/(R+P+V). Prior volume is modeled as one hypothetical swap with fee retained in the pool. There are no intervening buys or arbitrage. The chart ranges from 0.01 to 3 times the specified sale. The model assumes constant product and balanced reserves even for concentrated pools. It cannot establish token safety or predict real routing, transfer restrictions, network costs, price divergence or fiat conversion. A quote token may itself be volatile. No trade execution.

### Pool activity
24h volume, buy and sell counts and USD price change are pool-specific. If the selected mint is the quote token, trade directions are reversed and base-token price change is withheld. Hourly volatility is the population standard deviation of USD log returns from open to close for the last 24 completed UTC hours from GeckoTerminal. Missing hourly candles suppress the statistic. These measures describe recent trading and do not enter the single-sale calculation.
When the pool has insufficient data, explicitly labeled global indicators may be used. Global price change comes from CoinGecko and global volatility requires 25 hourly USD observations within the first 15 minutes of each hour, covering 24 consecutive returns.

### Market and Solana monitor

The first list uses CoinGecko coins/markets ranked by market cap. The second uses Jupiter Tokens v2 toptraded/24h. Market currency uses Coinbase USD rates. Where supported, a curated ticker mapping compares global prices with Coinbase. Search is scoped to the selected list's provider. Solana token contracts and wrapped assets are separate from native Bitcoin or Ethereum. Check mint addresses, especially for duplicate symbols.

For successful pre-buy checks the monitor samples a fixed Solana pool, up to 61 liquidity readings in memory. Swap totals are calculated from recent GeckoTerminal trades, not LP deposits/withdrawals. The large-trade list is filtered at USD 10,000 and deduplicated by transaction. Heuristics flag 3% price gaps, 10% liquidity declines, 50% concentration or three sampled large sales over 15 minutes. These are investigation prompts only, not evidence of manipulation.

PublicNode reads initial top accounts via getMultipleAccounts. Up to five public wallets can be watched for the selected asset. These addresses and derived standard token accounts go to PublicNode. No keys or signatures. Native SOL uses lamports, SPL balances use a specific token account or the standard associated address only. Other token accounts are not aggregated. Balances and changes are approximate. Public APIs may throttle, cache, omit or delay results. Automatic polling occurs every minute while visible. Quotes are manual. Refreshing the analysis resets the watchlist. No persistent storage.

### Global markets & exchange depth
Select a CoinGecko listing for 24-hour, 7-day and 30-day price history, sampled peak-to-trough drawdown, turnover and distance below the recent high when available. Historical BRL values are translated using current FX. Sources are labeled. CoinLore can supply a fallback ranking, Kraken can supply candles and Coinbase can supply fallback rates. Charts are fetched on selection or period change. FX and rankings are refreshed separately.

For explicitly mapped USD pairs, compare Coinbase Exchange level 2 with Kraken's first 100 levels. The calculator walks the asks with a budget net of the user-selected fee and sells that quantity into the bids, applying the same hypothetical fee again. The default 0% isolates the book spread. Insufficient depth yields no full estimate. These are independent snapshots, not guaranteed prices, and exclude minimum order sizes, rounding, withdrawals, taxes and FX costs. No trade or account is required. Choosing a global asset never treats the native chain as Solana. Select a Solana mint for the separate on-chain analysis.

## Wallet / Carteira

Enter a public Solana address. No private keys, signing or transaction submission. Jupiter Holdings discovers token accounts by public address. Positive balances are cross-checked in groups of ten with getMultipleAccounts. Closed and zeroed accounts are dropped. Unconfirmed balances are labeled, and tokens marked excludeFromNetWorth stay outside the subtotal. Jupiter, PublicNode, OnFinality and Solana public RPCs can receive addresses. getBalance and getTokenAccountsByOwner cover native SOL and positive SPL / Token-2022 balances by account. Provider restrictions may prevent enumeration. In that case scan standard associated accounts in groups of ten for USDC, SOL, JUP, Jupiter top-traded mints and user-specified mints. A partial result is a subtotal. It may miss unlisted tokens, nonstandard accounts, LP or staked positions. Symbols are unverified. Check mints.

Gross quotes use Raydium, falling back to Jupiter. The queue checks eligible positions automatically and can be interrupted and resumed. Raw fractions round down and are quoted independently. USDC needs no swap. CoinGecko or Coinbase supplies conversion. Market references use CoinGecko first, with fallback attribution by source. No guarantee of execution. The screen alert checks the selected pool every 60 seconds while visible against its initial USD liquidity. A standalone monitor can stay open after closing the main page. The optional unpacked Chrome extension in alerts/ runs independently via chrome.alarms while Chrome is running. It persists only public pool settings and readings, never wallet information. If notifications are disabled, check the extension popup. No checks while the device is offline or asleep. Run node monitor-test.cjs for simulated threshold crossings. Repackage after changes with cp dist/watch-core.js alerts/ followed by (cd alerts && zip -q ../dist/callisto-monitor.zip *.js *.html *.json *.png).

Test on-chain requests a fresh Raydium quote and unsigned V0 build for the public address at 50 bps tolerance and 50000 micro-lamports per compute unit. Only single-transaction routes with the expected payer are simulated via simulateTransaction with replaceRecentBlockhash and without signature verification. Fees come from the simulation or getFeeForMessage. Net is the quoted output less converted network fee, excluding rent deposits, taxes and withdrawals. Simulations do not prove signing authority. No multi-transaction test or estimate of combined execution across positions.

Run node test.cjs and node wallet-test.cjs.

### Reference price and attribution

The Wallet comparison uses the actual quoted raw token amount for each fraction, rounded down to whole token base units. Its reference value in USDC is quantity × USD token price ÷ USD price of USDC. The signed difference compares the independent route quote with this reference before network fees. It includes timing and venue differences and is not a pure slippage measurement. Run `node sources-test.cjs` to check the arithmetic.

For the selected token we prefer CoinGecko simple prices and, for additional Solana mints, try CoinGecko on-chain token prices and GeckoTerminal before a DEX Screener pool reference. The exchange-rate source is shown separately. The Solana top-traded list uses Jupiter. Fallback prices, market rankings, charts, routes and liquidity alerts retain the actual provider's name.

[Data provided by CoinGecko](https://www.coingecko.com/en/api/) · [On-chain data provided by GeckoTerminal](https://www.geckoterminal.com/). Unmodified brand assets from the [official brand kit](https://brand.coingecko.com/resources/brand-kit) are used for attribution only.

## Callisto Lens 2.0

The default language and currency are English and USD. Browser preferences override both. Callisto Score uses experimental bands of 80–100, 50–79 and 0–49 for easier, moderate and harder estimated sales. It does not estimate probability of execution. The explanation groups positive market shortfalls by mint, listing up to three contributors until at least 80% is explained. Quotes above market do not offset this calculation. A daily liquidity warning identifies a matching pool with a lower USD reading. A change in USD depth alone cannot establish a withdrawal by a liquidity provider.

In position details, request 24-hour activity for the observed pool. CoinGecko Onchain is queried first, then GeckoTerminal. The pool and mint must match. For quote-side mints, transaction directions are reversed. Failed quote requests can be retried separately. Balances, quoted recovery and Callisto Score have separate daily charts.

Connect wallet beside the language selector lists Phantom, Backpack and Solflare. Compatible Solana Wallet Standard providers and injected browser extensions are supported. The app requests access only after a user selects a detected wallet. It uses the public address to run analysis automatically. No signing or transaction methods are requested. Disconnecting or changing accounts clears the corresponding analysis. Automated tests use simulated providers. A previous manual Chrome test connected Phantom with an empty account. Some embedded browsers return -32603. Use the public address option if the extension fails. On mobile, use the wallet's own compatible browser or paste the public address. There is no automatic app switching or deep link connection.

In Alerts, start monitoring when at least two favorites exist. This session compares up to five addresses with their initial Jupiter holdings every minute while visible. It reports balance changes by account, independent of saved quotes. Stop to discard the session. No Telegram, paid subscription or trading is involved.

## Privacy and review

Public queries expose IP addresses to the providers. Wallet lookups send the public address to Jupiter and RPC services. Quotes include token identifiers and amounts. Optional simulation also shares the public address with Raydium. Disconnecting is separate from deleting saved observations. On the Wallet entry page use Clear favorites and history to remove saved wallet records from this browser. Downloaded exports and provider logs are outside its scope. Do not enter secrets or approve signatures.

## Development

The December build includes read-only wallet import, a matched-position comparison, Callisto Score, coverage, local history, observation alerts and the sizing workflow. Adilson Santana led product direction and interface review. AI tools assisted with implementation, testing and documentation.
