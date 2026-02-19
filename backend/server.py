from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import yfinance as yf
from pycoingecko import CoinGeckoAPI
import pandas as pd
import numpy as np
from emergentintegrations.llm.chat import LlmChat, UserMessage
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# CoinGecko API
cg = CoinGeckoAPI()

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Pydantic Models
class WatchlistItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    symbol: str
    name: str
    asset_type: str  # 'stock' or 'crypto'
    added_at: datetime = Field(default_factory=datetime.utcnow)

class WatchlistCreate(BaseModel):
    symbol: str
    name: str
    asset_type: str

class StockData(BaseModel):
    symbol: str
    name: str
    current_price: float
    change: float
    change_percent: float
    market_cap: Optional[float] = None
    pe_ratio: Optional[float] = None
    eps: Optional[float] = None
    high_52w: Optional[float] = None
    low_52w: Optional[float] = None
    volume: Optional[int] = None
    avg_volume: Optional[int] = None
    dividend_yield: Optional[float] = None
    beta: Optional[float] = None
    sector: Optional[str] = None
    industry: Optional[str] = None

class CryptoData(BaseModel):
    id: str
    symbol: str
    name: str
    current_price: float
    change_24h: float
    change_percent_24h: float
    market_cap: Optional[float] = None
    volume_24h: Optional[float] = None
    circulating_supply: Optional[float] = None
    total_supply: Optional[float] = None
    ath: Optional[float] = None
    ath_change_percent: Optional[float] = None
    market_cap_rank: Optional[int] = None

class HistoricalData(BaseModel):
    dates: List[str]
    prices: List[float]
    volumes: List[float]

class TechnicalIndicators(BaseModel):
    rsi: Optional[float] = None
    macd: Optional[float] = None
    macd_signal: Optional[float] = None
    sma_20: Optional[float] = None
    sma_50: Optional[float] = None
    sma_200: Optional[float] = None
    ema_12: Optional[float] = None
    ema_26: Optional[float] = None
    bollinger_upper: Optional[float] = None
    bollinger_lower: Optional[float] = None

class AnalysisResult(BaseModel):
    symbol: str
    recommendation: str  # 'BUY', 'HOLD', 'SELL'
    confidence: str  # 'HIGH', 'MEDIUM', 'LOW'
    summary: str
    pros: List[str]
    cons: List[str]
    price_target: Optional[str] = None
    risk_level: str  # 'LOW', 'MEDIUM', 'HIGH'

class SearchResult(BaseModel):
    symbol: str
    name: str
    asset_type: str
    exchange: Optional[str] = None

# Portfolio Models
class PortfolioHolding(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    symbol: str
    name: str
    asset_type: str  # 'stock' or 'crypto'
    quantity: float
    buy_price: float
    buy_date: datetime
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class PortfolioHoldingCreate(BaseModel):
    symbol: str
    name: str
    asset_type: str
    quantity: float
    buy_price: float
    buy_date: str  # ISO format date string
    notes: Optional[str] = None

class PortfolioHoldingWithPL(BaseModel):
    id: str
    symbol: str
    name: str
    asset_type: str
    quantity: float
    buy_price: float
    buy_date: datetime
    current_price: float
    current_value: float
    cost_basis: float
    profit_loss: float
    profit_loss_percent: float
    notes: Optional[str] = None

class PortfolioSummary(BaseModel):
    total_value: float
    total_cost: float
    total_profit_loss: float
    total_profit_loss_percent: float
    holdings_count: int
    top_gainers: List[dict]
    top_losers: List[dict]

# Price Alert Models
class PriceAlert(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    symbol: str
    name: str
    asset_type: str
    target_price: float
    condition: str  # 'above' or 'below'
    current_price_at_creation: float
    is_triggered: bool = False
    triggered_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class PriceAlertCreate(BaseModel):
    symbol: str
    name: str
    asset_type: str
    target_price: float
    condition: str
    current_price: float

# Compare Models
class CompareRequest(BaseModel):
    assets: List[dict]  # [{"symbol": "AAPL", "asset_type": "stock"}, ...]

# Helper functions for technical indicators
def calculate_rsi(prices: pd.Series, period: int = 14) -> float:
    if len(prices) < period + 1:
        return None
    delta = prices.diff()
    gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()
    rs = gain / loss
    rsi = 100 - (100 / (1 + rs))
    return round(rsi.iloc[-1], 2) if not pd.isna(rsi.iloc[-1]) else None

def calculate_macd(prices: pd.Series) -> tuple:
    if len(prices) < 26:
        return None, None
    ema_12 = prices.ewm(span=12, adjust=False).mean()
    ema_26 = prices.ewm(span=26, adjust=False).mean()
    macd = ema_12 - ema_26
    signal = macd.ewm(span=9, adjust=False).mean()
    return round(macd.iloc[-1], 4), round(signal.iloc[-1], 4)

def calculate_bollinger_bands(prices: pd.Series, period: int = 20) -> tuple:
    if len(prices) < period:
        return None, None
    sma = prices.rolling(window=period).mean()
    std = prices.rolling(window=period).std()
    upper = sma + (std * 2)
    lower = sma - (std * 2)
    return round(upper.iloc[-1], 2), round(lower.iloc[-1], 2)

def get_technical_indicators(hist_data: pd.DataFrame) -> TechnicalIndicators:
    if hist_data.empty or len(hist_data) < 5:
        return TechnicalIndicators()
    
    prices = hist_data['Close']
    
    rsi = calculate_rsi(prices)
    macd, macd_signal = calculate_macd(prices)
    bb_upper, bb_lower = calculate_bollinger_bands(prices)
    
    sma_20 = round(prices.rolling(window=20).mean().iloc[-1], 2) if len(prices) >= 20 else None
    sma_50 = round(prices.rolling(window=50).mean().iloc[-1], 2) if len(prices) >= 50 else None
    sma_200 = round(prices.rolling(window=200).mean().iloc[-1], 2) if len(prices) >= 200 else None
    
    ema_12 = round(prices.ewm(span=12, adjust=False).mean().iloc[-1], 2) if len(prices) >= 12 else None
    ema_26 = round(prices.ewm(span=26, adjust=False).mean().iloc[-1], 2) if len(prices) >= 26 else None
    
    return TechnicalIndicators(
        rsi=rsi,
        macd=macd,
        macd_signal=macd_signal,
        sma_20=sma_20,
        sma_50=sma_50,
        sma_200=sma_200,
        ema_12=ema_12,
        ema_26=ema_26,
        bollinger_upper=bb_upper,
        bollinger_lower=bb_lower
    )

# API Routes
@api_router.get("/")
async def root():
    return {"message": "Stock & Crypto Analyzer API"}

@api_router.get("/search")
async def search_assets(q: str):
    """Search for stocks and cryptocurrencies"""
    results = []
    
    # Search stocks using yfinance
    try:
        query = q.upper()
        # Try direct ticker lookup
        ticker = yf.Ticker(query)
        info = ticker.info
        if info and info.get('symbol'):
            results.append(SearchResult(
                symbol=info.get('symbol', query),
                name=info.get('shortName') or info.get('longName') or query,
                asset_type='stock',
                exchange=info.get('exchange')
            ))
    except Exception as e:
        logger.warning(f"Stock search error: {e}")
    
    # Search crypto using CoinGecko
    try:
        coins = cg.search(q)
        for coin in coins.get('coins', [])[:5]:
            results.append(SearchResult(
                symbol=coin.get('symbol', '').upper(),
                name=coin.get('name', ''),
                asset_type='crypto',
                exchange=None
            ))
    except Exception as e:
        logger.warning(f"Crypto search error: {e}")
    
    return results

@api_router.get("/stock/{symbol}")
async def get_stock_data(symbol: str):
    """Get detailed stock data"""
    try:
        ticker = yf.Ticker(symbol.upper())
        info = ticker.info
        
        if not info or not info.get('currentPrice') and not info.get('regularMarketPrice'):
            raise HTTPException(status_code=404, detail="Stock not found")
        
        current_price = info.get('currentPrice') or info.get('regularMarketPrice', 0)
        prev_close = info.get('previousClose') or info.get('regularMarketPreviousClose', current_price)
        change = current_price - prev_close
        change_percent = (change / prev_close * 100) if prev_close else 0
        
        return StockData(
            symbol=info.get('symbol', symbol.upper()),
            name=info.get('shortName') or info.get('longName') or symbol.upper(),
            current_price=round(current_price, 2),
            change=round(change, 2),
            change_percent=round(change_percent, 2),
            market_cap=info.get('marketCap'),
            pe_ratio=info.get('trailingPE'),
            eps=info.get('trailingEps'),
            high_52w=info.get('fiftyTwoWeekHigh'),
            low_52w=info.get('fiftyTwoWeekLow'),
            volume=info.get('volume'),
            avg_volume=info.get('averageVolume'),
            dividend_yield=info.get('dividendYield'),
            beta=info.get('beta'),
            sector=info.get('sector'),
            industry=info.get('industry')
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching stock data: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/stock/{symbol}/history")
async def get_stock_history(symbol: str, period: str = "3mo"):
    """Get historical stock data and technical indicators"""
    try:
        ticker = yf.Ticker(symbol.upper())
        hist = ticker.history(period=period)
        
        if hist.empty:
            raise HTTPException(status_code=404, detail="No historical data found")
        
        # Get extended history for technical indicators
        hist_extended = ticker.history(period="1y")
        indicators = get_technical_indicators(hist_extended)
        
        return {
            "historical": HistoricalData(
                dates=[d.strftime('%Y-%m-%d') for d in hist.index],
                prices=[round(p, 2) for p in hist['Close'].tolist()],
                volumes=[int(v) for v in hist['Volume'].tolist()]
            ),
            "indicators": indicators
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching stock history: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/crypto/{coin_id}")
async def get_crypto_data(coin_id: str):
    """Get detailed cryptocurrency data"""
    try:
        coin = cg.get_coin_by_id(coin_id.lower(), localization=False, tickers=False, community_data=False, developer_data=False)
        
        if not coin:
            raise HTTPException(status_code=404, detail="Cryptocurrency not found")
        
        market_data = coin.get('market_data', {})
        current_price = market_data.get('current_price', {}).get('usd', 0)
        change_24h = market_data.get('price_change_24h', 0) or 0
        change_percent_24h = market_data.get('price_change_percentage_24h', 0) or 0
        
        return CryptoData(
            id=coin.get('id', coin_id),
            symbol=coin.get('symbol', '').upper(),
            name=coin.get('name', ''),
            current_price=current_price,
            change_24h=round(change_24h, 4),
            change_percent_24h=round(change_percent_24h, 2),
            market_cap=market_data.get('market_cap', {}).get('usd'),
            volume_24h=market_data.get('total_volume', {}).get('usd'),
            circulating_supply=market_data.get('circulating_supply'),
            total_supply=market_data.get('total_supply'),
            ath=market_data.get('ath', {}).get('usd'),
            ath_change_percent=market_data.get('ath_change_percentage', {}).get('usd'),
            market_cap_rank=market_data.get('market_cap_rank')
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching crypto data: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/crypto/{coin_id}/history")
async def get_crypto_history(coin_id: str, days: int = 90):
    """Get historical cryptocurrency data"""
    try:
        market_chart = cg.get_coin_market_chart_by_id(coin_id.lower(), vs_currency='usd', days=days)
        
        if not market_chart or not market_chart.get('prices'):
            raise HTTPException(status_code=404, detail="No historical data found")
        
        prices_data = market_chart.get('prices', [])
        volumes_data = market_chart.get('total_volumes', [])
        
        dates = [datetime.fromtimestamp(p[0]/1000).strftime('%Y-%m-%d') for p in prices_data]
        prices = [round(p[1], 6) for p in prices_data]
        volumes = [int(v[1]) for v in volumes_data]
        
        # Calculate technical indicators from price data
        if len(prices) > 0:
            prices_series = pd.Series(prices)
            rsi = calculate_rsi(prices_series)
            macd, macd_signal = calculate_macd(prices_series)
            bb_upper, bb_lower = calculate_bollinger_bands(prices_series)
            sma_20 = round(prices_series.rolling(window=20).mean().iloc[-1], 6) if len(prices) >= 20 else None
            sma_50 = round(prices_series.rolling(window=50).mean().iloc[-1], 6) if len(prices) >= 50 else None
            
            indicators = TechnicalIndicators(
                rsi=rsi,
                macd=macd,
                macd_signal=macd_signal,
                sma_20=sma_20,
                sma_50=sma_50,
                bollinger_upper=bb_upper,
                bollinger_lower=bb_lower
            )
        else:
            indicators = TechnicalIndicators()
        
        return {
            "historical": HistoricalData(
                dates=dates,
                prices=prices,
                volumes=volumes
            ),
            "indicators": indicators
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching crypto history: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/trending")
async def get_trending():
    """Get trending stocks and cryptocurrencies"""
    trending_stocks = []
    trending_crypto = []
    
    # Popular US stocks
    popular_symbols = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'META', 'TSLA']
    
    for symbol in popular_symbols:
        try:
            ticker = yf.Ticker(symbol)
            info = ticker.info
            current_price = info.get('currentPrice') or info.get('regularMarketPrice', 0)
            prev_close = info.get('previousClose') or info.get('regularMarketPreviousClose', current_price)
            change = current_price - prev_close
            change_percent = (change / prev_close * 100) if prev_close else 0
            
            trending_stocks.append({
                'symbol': symbol,
                'name': info.get('shortName', symbol),
                'price': round(current_price, 2),
                'change': round(change, 2),
                'change_percent': round(change_percent, 2)
            })
        except Exception as e:
            logger.warning(f"Error fetching {symbol}: {e}")
    
    # Trending cryptocurrencies
    try:
        crypto_list = cg.get_coins_markets(vs_currency='usd', order='market_cap_desc', per_page=7, page=1)
        for coin in crypto_list:
            trending_crypto.append({
                'id': coin.get('id'),
                'symbol': coin.get('symbol', '').upper(),
                'name': coin.get('name'),
                'price': coin.get('current_price', 0),
                'change_percent': round(coin.get('price_change_percentage_24h', 0) or 0, 2),
                'image': coin.get('image')
            })
    except Exception as e:
        logger.warning(f"Error fetching trending crypto: {e}")
    
    return {
        'stocks': trending_stocks,
        'crypto': trending_crypto
    }

class AnalyzeRequest(BaseModel):
    symbol: str
    asset_type: str  # 'stock' or 'crypto'
    data: Dict[str, Any]
    indicators: Optional[Dict[str, Any]] = None

@api_router.post("/analyze")
async def analyze_asset(request: AnalyzeRequest):
    """AI-powered analysis of stock or cryptocurrency"""
    try:
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            raise HTTPException(status_code=500, detail="API key not configured")
        
        # Prepare context for AI
        if request.asset_type == 'stock':
            context = f"""
Analyze the following stock:
Symbol: {request.symbol}
Current Price: ${request.data.get('current_price', 'N/A')}
Price Change: {request.data.get('change_percent', 'N/A')}%
Market Cap: ${request.data.get('market_cap', 'N/A')}
P/E Ratio: {request.data.get('pe_ratio', 'N/A')}
EPS: {request.data.get('eps', 'N/A')}
52-Week High: ${request.data.get('high_52w', 'N/A')}
52-Week Low: ${request.data.get('low_52w', 'N/A')}
Volume: {request.data.get('volume', 'N/A')}
Beta: {request.data.get('beta', 'N/A')}
Sector: {request.data.get('sector', 'N/A')}
Industry: {request.data.get('industry', 'N/A')}
"""
        else:
            context = f"""
Analyze the following cryptocurrency:
Name: {request.data.get('name', request.symbol)}
Symbol: {request.symbol}
Current Price: ${request.data.get('current_price', 'N/A')}
24h Change: {request.data.get('change_percent_24h', 'N/A')}%
Market Cap: ${request.data.get('market_cap', 'N/A')}
24h Volume: ${request.data.get('volume_24h', 'N/A')}
Circulating Supply: {request.data.get('circulating_supply', 'N/A')}
All-Time High: ${request.data.get('ath', 'N/A')}
ATH Change: {request.data.get('ath_change_percent', 'N/A')}%
Market Cap Rank: #{request.data.get('market_cap_rank', 'N/A')}
"""
        
        if request.indicators:
            context += f"""

Technical Indicators:
RSI (14): {request.indicators.get('rsi', 'N/A')}
MACD: {request.indicators.get('macd', 'N/A')}
MACD Signal: {request.indicators.get('macd_signal', 'N/A')}
SMA 20: {request.indicators.get('sma_20', 'N/A')}
SMA 50: {request.indicators.get('sma_50', 'N/A')}
SMA 200: {request.indicators.get('sma_200', 'N/A')}
Bollinger Upper: {request.indicators.get('bollinger_upper', 'N/A')}
Bollinger Lower: {request.indicators.get('bollinger_lower', 'N/A')}
"""
        
        # Initialize AI chat
        chat = LlmChat(
            api_key=api_key,
            session_id=f"analysis-{request.symbol}-{datetime.utcnow().timestamp()}",
            system_message="""You are an expert financial analyst specializing in stocks and cryptocurrencies. 
Provide clear, actionable investment analysis. Always include:
1. A clear recommendation: BUY, HOLD, or SELL
2. Confidence level: HIGH, MEDIUM, or LOW
3. Risk level: LOW, MEDIUM, or HIGH
4. 2-3 key pros (strengths/opportunities)
5. 2-3 key cons (risks/weaknesses)
6. A brief summary (2-3 sentences)
7. Optional price target or outlook

Format your response as JSON with these exact fields:
{
  "recommendation": "BUY/HOLD/SELL",
  "confidence": "HIGH/MEDIUM/LOW",
  "risk_level": "LOW/MEDIUM/HIGH",
  "pros": ["pro1", "pro2", "pro3"],
  "cons": ["con1", "con2", "con3"],
  "summary": "Your analysis summary",
  "price_target": "Optional price target or outlook"
}

IMPORTANT: Return ONLY the JSON object, no additional text or markdown."""
        ).with_model("openai", "gpt-4o")
        
        user_message = UserMessage(text=context)
        response = await chat.send_message(user_message)
        
        # Parse AI response
        import json
        try:
            # Clean the response - remove markdown code blocks if present
            clean_response = response.strip()
            if clean_response.startswith('```'):
                clean_response = clean_response.split('\n', 1)[1]
                clean_response = clean_response.rsplit('```', 1)[0]
            analysis = json.loads(clean_response)
        except json.JSONDecodeError:
            # Fallback parsing
            analysis = {
                "recommendation": "HOLD",
                "confidence": "MEDIUM",
                "risk_level": "MEDIUM",
                "pros": ["Market presence", "Liquidity"],
                "cons": ["Market volatility", "Economic uncertainty"],
                "summary": response[:500],
                "price_target": None
            }
        
        return AnalysisResult(
            symbol=request.symbol,
            recommendation=analysis.get('recommendation', 'HOLD'),
            confidence=analysis.get('confidence', 'MEDIUM'),
            summary=analysis.get('summary', ''),
            pros=analysis.get('pros', []),
            cons=analysis.get('cons', []),
            price_target=analysis.get('price_target'),
            risk_level=analysis.get('risk_level', 'MEDIUM')
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error analyzing asset: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Watchlist endpoints
@api_router.get("/watchlist", response_model=List[WatchlistItem])
async def get_watchlist():
    """Get all watchlist items"""
    items = await db.watchlist.find().to_list(100)
    return [WatchlistItem(**item) for item in items]

@api_router.post("/watchlist", response_model=WatchlistItem)
async def add_to_watchlist(item: WatchlistCreate):
    """Add item to watchlist"""
    # Check if already exists
    existing = await db.watchlist.find_one({"symbol": item.symbol, "asset_type": item.asset_type})
    if existing:
        raise HTTPException(status_code=400, detail="Already in watchlist")
    
    watchlist_item = WatchlistItem(**item.dict())
    await db.watchlist.insert_one(watchlist_item.dict())
    return watchlist_item

@api_router.delete("/watchlist/{item_id}")
async def remove_from_watchlist(item_id: str):
    """Remove item from watchlist"""
    result = await db.watchlist.delete_one({"id": item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"message": "Removed from watchlist"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
