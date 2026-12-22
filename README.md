# Prediction.com plugin for Claude and Codex

Ask your AI assistant about prediction markets. This plugin connects Claude Code, Claude and Codex to live Prediction.com data: prices, odds and history for the same question across Kalshi, Polymarket, PredictIt and other venues, in one format.

It gives your assistant two things:

- **The Prediction.com MCP server**, hosted at `https://mcp.prediction.com/mcp`. Nothing runs on your computer and there is no API key to paste. You sign in with your Prediction.com account in the browser.
- **Three research skills** that tell the assistant how to find markets, compare them across venues and read a price history carefully.

Everything is read-only. The plugin cannot place trades or move money.

## Install

### Claude Code

```
/plugin install prediction-com --marketplace PredictionHunt/prediction-com-plugin
```

On Claude Code versions before 2.1.275, add the marketplace first:

```
/plugin marketplace add PredictionHunt/prediction-com-plugin
/plugin install prediction-com@prediction-com
```

Then run `/mcp`, choose the Prediction.com server and sign in.

### Codex

```
codex plugin marketplace add PredictionHunt/prediction-com-plugin
codex plugin add prediction-com@prediction-com
codex mcp login prediction
```

### Claude, ChatGPT, Cursor, VS Code and other MCP clients

Add the server by its URL wherever your assistant adds a custom connector or remote MCP server:

```
https://mcp.prediction.com/mcp
```

Step-by-step guides for each client are at [prediction.com/api/docs/mcp](https://prediction.com/api/docs/mcp).

## Try it

Ask in plain English. Your assistant picks the right tool.

- "How do Kalshi and Polymarket price the next Fed decision?"
- "Which prediction markets are open on the next Federal Reserve rate decision?"
- "Chart how the Fed cut odds moved over the last month."
- "Which prediction markets moved the most today?"

More examples, grouped by task, are on the [use cases page](https://prediction.com/api/docs/mcp/use-cases).

## Skills

| Skill | What it does |
| --- | --- |
| `research-market-topic` | Finds markets on a subject and summarizes what they show |
| `compare-market-prices` | Finds the same question on other venues and compares current quotes |
| `review-price-history` | Summarizes a market's price movement over a period |

The server itself offers 32 read-only tools. In assistants that support MCP Apps, many answers also come with a visual card, such as prices side by side or a price chart. The full list is in the [MCP docs](https://prediction.com/api/docs/mcp).

## Sign-in and access

Without an account, you can search for active events and markets and see a short preview of matching titles. Prices, cross-venue matching and price history need a Prediction.com account. Your assistant shows a sign-in prompt when one of those is first needed, and sign-in happens on prediction.com in your browser. What you can access depends on your account and plan.

## What it connects to

The plugin connects to one remote server, `https://mcp.prediction.com/mcp`, operated by Prediction.com. Your assistant sends the server the inputs of each tool call, such as a search phrase or a market ID, plus your access token once you sign in. The plugin contains no scripts or hooks and installs nothing on your computer.

See the [privacy policy](https://prediction.com/privacy) and [terms](https://prediction.com/terms).

## What it does not do

The plugin is read-only. It cannot place trades, move money, open venue accounts or manage a wallet. It does not recommend bets. Prices are market data, not financial advice, and a market price can be wrong. Prediction.com is for people aged 18 and over.

## What is in this repository

| Path | Contents |
| --- | --- |
| `prediction-com/` | The plugin for Claude and Claude Code |
| `codex/prediction-com/` | The plugin for Codex |
| `installer/` | A setup command that adds the server to Claude Code, Codex, Cursor and VS Code (not on npm yet) |
| `.claude-plugin/marketplace.json` | Lets Claude Code install the plugin from this repository |
| `.agents/plugins/marketplace.json` | Lets Codex install the plugin from this repository |

Both plugin folders carry the same three skills and point at the same server. They differ only in the manifest each tool reads.

## Troubleshooting

- **No sign-in prompt, or sign-in fails:** disconnect Prediction.com in your assistant's connector or MCP settings, then connect again. In Claude Code, use `/mcp`. In Codex, run `codex mcp login prediction`.
- **No markets found:** use a shorter, more specific phrase, such as a name or event.
- **A price is missing:** that market has no recent quote. Try again later, or ask for its price history.
- **A tool is unavailable:** your account may not include that data.

## Support

Contact [Prediction.com support](https://prediction.com/contact), or open an issue in this repository.

## License

MIT. See [LICENSE](LICENSE).

Prediction.com is independent of the venues named here, and of Anthropic and OpenAI.
