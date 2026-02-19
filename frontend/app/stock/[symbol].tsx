import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import { LineChart } from 'react-native-gifted-charts';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const screenWidth = Dimensions.get('window').width;

interface StockData {
  symbol: string;
  name: string;
  current_price: number;
  change: number;
  change_percent: number;
  market_cap: number | null;
  pe_ratio: number | null;
  eps: number | null;
  high_52w: number | null;
  low_52w: number | null;
  volume: number | null;
  avg_volume: number | null;
  dividend_yield: number | null;
  beta: number | null;
  sector: string | null;
  industry: string | null;
}

interface HistoricalData {
  dates: string[];
  prices: number[];
  volumes: number[];
}

interface TechnicalIndicators {
  rsi: number | null;
  macd: number | null;
  macd_signal: number | null;
  sma_20: number | null;
  sma_50: number | null;
  sma_200: number | null;
  bollinger_upper: number | null;
  bollinger_lower: number | null;
}

interface AnalysisResult {
  symbol: string;
  recommendation: string;
  confidence: string;
  summary: string;
  pros: string[];
  cons: string[];
  price_target: string | null;
  risk_level: string;
}

type TimePeriod = '1d' | '1mo' | '3mo' | '6mo' | '1y';

export default function StockDetailScreen() {
  const { symbol } = useLocalSearchParams<{ symbol: string }>();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<TimePeriod>('1d');

  // Fetch stock data
  const { data: stockData, isLoading: stockLoading, error: stockError } = useQuery<StockData>({
    queryKey: ['stock', symbol],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/stock/${symbol}`);
      if (!response.ok) throw new Error('Failed to fetch stock data');
      return response.json();
    },
  });

  // Fetch historical data
  const { data: historyData, isLoading: historyLoading } = useQuery<{ historical: HistoricalData; indicators: TechnicalIndicators }>({
    queryKey: ['stock-history', symbol, period],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/stock/${symbol}/history?period=${period}`);
      if (!response.ok) throw new Error('Failed to fetch history');
      return response.json();
    },
  });

  // AI Analysis mutation
  const analysisMutation = useMutation<AnalysisResult>({
    mutationFn: async () => {
      const response = await fetch(`${API_URL}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          asset_type: 'stock',
          data: stockData,
          indicators: historyData?.indicators,
        }),
      });
      if (!response.ok) throw new Error('Failed to analyze');
      return response.json();
    },
  });

  // Add to watchlist mutation
  const watchlistMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`${API_URL}/api/watchlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: stockData?.symbol,
          name: stockData?.name,
          asset_type: 'stock',
        }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to add');
      }
      return response.json();
    },
    onSuccess: () => {
      Alert.alert('Success', 'Added to watchlist!');
    },
    onError: (error: Error) => {
      Alert.alert('Info', error.message);
    },
  });

  const formatNumber = (num: number | null | undefined) => {
    if (num === null || num === undefined) return 'N/A';
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toLocaleString()}`;
  };

  const getRecommendationColor = (rec: string) => {
    switch (rec) {
      case 'BUY': return '#10b981';
      case 'SELL': return '#ef4444';
      default: return '#f59e0b';
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'LOW': return '#10b981';
      case 'HIGH': return '#ef4444';
      default: return '#f59e0b';
    }
  };

  // Prepare chart data - sample for performance
  const sampleRate = Math.max(1, Math.floor((historyData?.historical?.prices?.length || 0) / 80));
  const chartData = historyData?.historical?.prices
    ?.filter((_, index) => index % sampleRate === 0)
    .map((price) => ({ value: price })) || [];

  if (stockLoading) {
    return (
      <View style={[styles.container, styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>Loading stock data...</Text>
      </View>
    );
  }

  if (stockError || !stockData) {
    return (
      <View style={[styles.container, styles.centered, { paddingTop: insets.top }]}>
        <Ionicons name="alert-circle" size={48} color="#ef4444" />
        <Text style={styles.errorText}>Failed to load stock data</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backIcon}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.symbol}>{stockData.symbol}</Text>
          <Text style={styles.name} numberOfLines={1}>{stockData.name}</Text>
        </View>
        <TouchableOpacity
          style={styles.watchlistIcon}
          onPress={() => watchlistMutation.mutate()}
          disabled={watchlistMutation.isPending}
        >
          {watchlistMutation.isPending ? (
            <ActivityIndicator size="small" color="#f59e0b" />
          ) : (
            <Ionicons name="bookmark-outline" size={24} color="#f59e0b" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Price Section */}
        <View style={styles.priceSection}>
          <Text style={styles.currentPrice}>${stockData.current_price.toLocaleString()}</Text>
          <View style={[
            styles.changeContainer,
            { backgroundColor: stockData.change >= 0 ? '#10b981' : '#ef4444' }
          ]}>
            <Ionicons
              name={stockData.change >= 0 ? 'arrow-up' : 'arrow-down'}
              size={16}
              color="white"
            />
            <Text style={styles.changeText}>
              ${Math.abs(stockData.change).toFixed(2)} ({Math.abs(stockData.change_percent).toFixed(2)}%)
            </Text>
          </View>
        </View>

        {/* Chart */}
        <View style={styles.chartSection}>
          <View style={styles.periodSelector}>
            {(['1d', '1mo', '3mo', '6mo', '1y'] as TimePeriod[]).map((p) => (
              <TouchableOpacity
                key={p}
                style={[styles.periodButton, period === p && styles.activePeriod]}
                onPress={() => setPeriod(p)}
              >
                <Text style={[styles.periodText, period === p && styles.activePeriodText]}>
                  {p.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          
          {historyLoading ? (
            <View style={styles.chartLoading}>
              <ActivityIndicator size="small" color="#3b82f6" />
            </View>
          ) : chartData.length > 0 ? (
            <View style={styles.chartContainer}>
              <LineChart
                data={chartData}
                width={screenWidth - 60}
                height={180}
                color={stockData.change >= 0 ? '#10b981' : '#ef4444'}
                thickness={2}
                hideDataPoints
                hideRules
                hideYAxisText
                hideAxesAndRules
                areaChart
                startFillColor={stockData.change >= 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}
                endFillColor={stockData.change >= 0 ? 'rgba(16, 185, 129, 0.01)' : 'rgba(239, 68, 68, 0.01)'}
                startOpacity={0.9}
                endOpacity={0.1}
                curved
                isAnimated
              />
            </View>
          ) : null}
        </View>

        {/* AI Analysis Button */}
        <TouchableOpacity
          style={[
            styles.analyzeButton,
            analysisMutation.isPending && styles.analyzeButtonDisabled
          ]}
          onPress={() => analysisMutation.mutate()}
          disabled={analysisMutation.isPending}
        >
          {analysisMutation.isPending ? (
            <>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={styles.analyzeButtonText}>Analyzing with AI...</Text>
            </>
          ) : (
            <>
              <Ionicons name="sparkles" size={20} color="#fff" />
              <Text style={styles.analyzeButtonText}>Get AI Analysis</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Analysis Result */}
        {analysisMutation.data && (
          <View style={styles.analysisSection}>
            <Text style={styles.sectionTitle}>AI Analysis</Text>
            
            <View style={styles.recommendationRow}>
              <View style={[
                styles.recommendationBadge,
                { backgroundColor: getRecommendationColor(analysisMutation.data.recommendation) }
              ]}>
                <Text style={styles.recommendationText}>
                  {analysisMutation.data.recommendation}
                </Text>
              </View>
              <View style={styles.confidenceContainer}>
                <Text style={styles.confidenceLabel}>Confidence</Text>
                <Text style={styles.confidenceValue}>{analysisMutation.data.confidence}</Text>
              </View>
              <View style={styles.riskContainer}>
                <Text style={styles.riskLabel}>Risk</Text>
                <Text style={[
                  styles.riskValue,
                  { color: getRiskColor(analysisMutation.data.risk_level) }
                ]}>
                  {analysisMutation.data.risk_level}
                </Text>
              </View>
            </View>

            <Text style={styles.summaryText}>{analysisMutation.data.summary}</Text>

            {analysisMutation.data.price_target && (
              <View style={styles.priceTargetContainer}>
                <Ionicons name="flag" size={16} color="#3b82f6" />
                <Text style={styles.priceTargetText}>
                  Price Target: {analysisMutation.data.price_target}
                </Text>
              </View>
            )}

            <View style={styles.prosConsContainer}>
              <View style={styles.prosSection}>
                <Text style={styles.prosTitle}>Strengths</Text>
                {analysisMutation.data.pros.map((pro, index) => (
                  <View key={index} style={styles.proConItem}>
                    <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                    <Text style={styles.proConText}>{pro}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.consSection}>
                <Text style={styles.consTitle}>Risks</Text>
                {analysisMutation.data.cons.map((con, index) => (
                  <View key={index} style={styles.proConItem}>
                    <Ionicons name="alert-circle" size={16} color="#ef4444" />
                    <Text style={styles.proConText}>{con}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {/* Technical Indicators */}
        {historyData?.indicators && (
          <View style={styles.indicatorsSection}>
            <Text style={styles.sectionTitle}>Technical Indicators</Text>
            <View style={styles.indicatorsGrid}>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>RSI (14)</Text>
                <Text style={[
                  styles.indicatorValue,
                  historyData.indicators.rsi && historyData.indicators.rsi > 70 ? { color: '#ef4444' } :
                  historyData.indicators.rsi && historyData.indicators.rsi < 30 ? { color: '#10b981' } : null
                ]}>
                  {historyData.indicators.rsi?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>MACD</Text>
                <Text style={styles.indicatorValue}>
                  {historyData.indicators.macd?.toFixed(4) || 'N/A'}
                </Text>
              </View>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>SMA 20</Text>
                <Text style={styles.indicatorValue}>
                  ${historyData.indicators.sma_20?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>SMA 50</Text>
                <Text style={styles.indicatorValue}>
                  ${historyData.indicators.sma_50?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>SMA 200</Text>
                <Text style={styles.indicatorValue}>
                  ${historyData.indicators.sma_200?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.indicatorItem}>
                <Text style={styles.indicatorLabel}>Bollinger</Text>
                <Text style={styles.indicatorValueSmall}>
                  {historyData.indicators.bollinger_upper?.toFixed(2) || 'N/A'} / {historyData.indicators.bollinger_lower?.toFixed(2) || 'N/A'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Stock Details */}
        <View style={styles.detailsSection}>
          <Text style={styles.sectionTitle}>Stock Details</Text>
          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Market Cap</Text>
              <Text style={styles.detailValue}>{formatNumber(stockData.market_cap)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>P/E Ratio</Text>
              <Text style={styles.detailValue}>
                {stockData.pe_ratio?.toFixed(2) || 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>EPS</Text>
              <Text style={styles.detailValue}>
                {stockData.eps ? `$${stockData.eps.toFixed(2)}` : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>52W High</Text>
              <Text style={styles.detailValue}>
                {stockData.high_52w ? `$${stockData.high_52w.toFixed(2)}` : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>52W Low</Text>
              <Text style={styles.detailValue}>
                {stockData.low_52w ? `$${stockData.low_52w.toFixed(2)}` : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Volume</Text>
              <Text style={styles.detailValue}>
                {stockData.volume?.toLocaleString() || 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Avg Volume</Text>
              <Text style={styles.detailValue}>
                {stockData.avg_volume?.toLocaleString() || 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Beta</Text>
              <Text style={styles.detailValue}>
                {stockData.beta?.toFixed(2) || 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Dividend Yield</Text>
              <Text style={styles.detailValue}>
                {stockData.dividend_yield ? `${(stockData.dividend_yield * 100).toFixed(2)}%` : 'N/A'}
              </Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Sector</Text>
              <Text style={styles.detailValue} numberOfLines={1}>
                {stockData.sector || 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#888',
    marginTop: 16,
  },
  errorText: {
    color: '#ef4444',
    marginTop: 16,
    fontSize: 16,
  },
  backButton: {
    marginTop: 24,
    backgroundColor: '#3b82f6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  backIcon: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    marginLeft: 12,
  },
  symbol: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  name: {
    color: '#888',
    fontSize: 14,
  },
  watchlistIcon: {
    padding: 8,
  },
  priceSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  currentPrice: {
    color: '#fff',
    fontSize: 36,
    fontWeight: 'bold',
  },
  changeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 8,
    gap: 4,
  },
  changeText: {
    color: '#fff',
    fontWeight: '600',
  },
  chartSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  periodSelector: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  periodButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
  },
  activePeriod: {
    backgroundColor: '#3b82f6',
  },
  periodText: {
    color: '#888',
    fontWeight: '600',
    fontSize: 13,
  },
  activePeriodText: {
    color: '#fff',
  },
  chartLoading: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartContainer: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  analyzeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#8b5cf6',
    marginHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
    marginBottom: 20,
  },
  analyzeButtonDisabled: {
    opacity: 0.7,
  },
  analyzeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  analysisSection: {
    marginHorizontal: 20,
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  recommendationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  recommendationBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  recommendationText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  confidenceContainer: {
    alignItems: 'center',
  },
  confidenceLabel: {
    color: '#888',
    fontSize: 10,
  },
  confidenceValue: {
    color: '#fff',
    fontWeight: '600',
  },
  riskContainer: {
    alignItems: 'center',
  },
  riskLabel: {
    color: '#888',
    fontSize: 10,
  },
  riskValue: {
    fontWeight: '600',
  },
  summaryText: {
    color: '#ccc',
    lineHeight: 22,
    marginBottom: 16,
  },
  priceTargetContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    gap: 8,
  },
  priceTargetText: {
    color: '#3b82f6',
    fontWeight: '600',
  },
  prosConsContainer: {
    gap: 16,
  },
  prosSection: {},
  consSection: {},
  prosTitle: {
    color: '#10b981',
    fontWeight: '600',
    marginBottom: 8,
  },
  consTitle: {
    color: '#ef4444',
    fontWeight: '600',
    marginBottom: 8,
  },
  proConItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  proConText: {
    color: '#ccc',
    flex: 1,
  },
  indicatorsSection: {
    marginHorizontal: 20,
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  indicatorsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  indicatorItem: {
    width: '30%',
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 8,
  },
  indicatorLabel: {
    color: '#888',
    fontSize: 11,
    marginBottom: 4,
  },
  indicatorValue: {
    color: '#fff',
    fontWeight: '600',
  },
  indicatorValueSmall: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 11,
  },
  detailsSection: {
    marginHorizontal: 20,
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  detailItem: {
    width: '47%',
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 8,
  },
  detailLabel: {
    color: '#888',
    fontSize: 12,
    marginBottom: 4,
  },
  detailValue: {
    color: '#fff',
    fontWeight: '600',
  },
});
