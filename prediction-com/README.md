# Prediction.com

Research prediction markets in Claude. Find the markets on a topic, compare how different venues price the same question, and see how a price moved over time.

Prediction.com brings markets from several venues, including Kalshi, Polymarket and PredictIt, into one format, and links markets that ask the same question. This plugin gives Claude that data and three skills for reading it carefully.

## Install

In Claude Code:

```text
/plugin marketplace add PredictionHunt/prediction-com-plugin
/plugin install prediction-com@prediction-com
```

## Try it

- "Which prediction markets are open on the next Federal Reserve rate decision?"
- "Compare bids and asks for the next Fed decision on Kalshi and Polymarket."
- "How has the price of KXPRESPERSON-28-GNEWS on Kalshi moved over the last 30 days?"

## Skills

| Skill | What it does |
| --- | --- |
| `research-market-topic` | Finds markets on a subject and summarizes what they show |
| `compare-market-prices` | Finds the same question on other venues and compares current quotes |
| `review-price-history` | Summarizes a market's price movement over a period |

## Sign-in

Without an account, you can search for active events and markets and see a short preview of matching titles. Prices, cross-venue matching and price history need a Prediction.com account. Claude shows a sign-in prompt when one of those is first needed, and sign-in happens on prediction.com in your browser. What you can access depends on your account.

## What it connects to

The plugin connects to one remote server, `https://mcp.prediction.com/mcp`, operated by Prediction.com. Claude sends the server the inputs of each tool call, such as a search phrase or a market ID, plus your access token once you sign in. The plugin contains no scripts or hooks and installs nothing on your computer.

See the [privacy policy](https://prediction.com/privacy) and [terms](https://prediction.com/terms).

## What it does not do

The plugin is read-only. It cannot place trades, move money, open venue accounts or manage a wallet. It does not recommend bets. Prices are market data, not financial advice, and a market price can be wrong. Prediction.com is for people aged 18 and over.

Prediction.com is independent of the venues named here and of Anthropic.

## Troubleshooting

- **No sign-in prompt, or sign-in fails:** disconnect Prediction.com in your connector settings, or use `/mcp` in Claude Code, then connect again.
- **No markets found:** use a shorter, more specific phrase, such as a name or event.
- **A price is missing:** that market has no recent quote. Try again later, or ask for its price history.
- **A tool is unavailable:** your account may not include that data.

For help, contact [support](https://prediction.com/contact).
