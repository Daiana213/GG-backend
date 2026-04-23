const express      = require('express');
const router       = express.Router();
const yahooFinance = require('yahoo-finance2').default;

// GET /market/crypto — Proxy CoinGecko
router.get('/crypto', async (req, res) => {
  try {
    const response = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether&vs_currencies=usd&include_24hr_change=true'
    );
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'No se pudo obtener datos de cripto' });
  }
});

// GET /market/stocks?symbols=AAPL,MSFT,NVDA — Precios acciones US
router.get('/stocks', async (req, res) => {
  try {
    const symbols = (req.query.symbols || 'AAPL,MSFT,GOOGL,NVDA').split(',');
    const results = await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const quote = await yahooFinance.quote(symbol.trim());
          return {
            symbol:        quote.symbol,
            name:          quote.longName ?? quote.shortName,
            price:         quote.regularMarketPrice,
            change_pct:    quote.regularMarketChangePercent,
            currency:      quote.currency,
          };
        } catch {
          return { symbol, error: 'No se pudo obtener precio' };
        }
      })
    );
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;