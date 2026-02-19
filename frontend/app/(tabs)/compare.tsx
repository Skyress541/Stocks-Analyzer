import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface ComparisonAsset {
  symbol: string;
  name: string;
  asset_type: string;
  current_price: number;
  change_percent: number;
  market_cap?: number;
  pe_ratio?: number;
  ytd_return?: number;
  volume?: number;
  volume_24h?: number;
  beta?: number;
  '52w_high'?: number;
  '52w_low'?: number;
  ath?: number;
  ath_change?: number;
  market_cap_rank?: number;
  error?: string;
}

export default function CompareScreen() {
  const insets = useSafeAreaInsets();
  const [assets, setAssets] = useState<{ symbol: string; asset_type: string }[]>([]);
  const [newSymbol, setNewSymbol] = useState('');
  const [newAssetType, setNewAssetType] = useState<'stock' | 'crypto'>('stock');
  const [comparisonResults, setComparisonResults] = useState<ComparisonAsset[]>([]);

  const compareMutation = useMutation<ComparisonAsset[]>({
    mutationFn: async () => {
      const response = await fetch(`${API_URL}/api/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assets }),
      });
      if (!response.ok) throw new Error('Failed to compare assets');
      return response.json();
    },
    onSuccess: (data) => {
      setComparisonResults(data);
    },
    onError: (error: Error) => {
      Alert.alert('Error', error.message);
    },
  });

  const addAsset = () => {
    if (!newSymbol.trim()) {
      Alert.alert('Error', 'Please enter a symbol');
      return;
    }
    if (assets.length >= 5) {
      Alert.alert('Limit Reached', 'You can compare up to 5 assets');
      return;
    }
    const symbolToAdd = newAssetType === 'stock' ? newSymbol.toUpperCase() : newSymbol.toLowerCase();
    if (assets.find(a => a.symbol.toLowerCase() === symbolToAdd.toLowerCase() && a.asset_type === newAssetType)) {
      Alert.alert('Duplicate', 'This asset is already in the list');
      return;
    }

    setAssets([...assets, { symbol: symbolToAdd, asset_type: newAssetType }]);
    setNewSymbol('');
    setComparisonResults([]);
  };

  const removeAsset = (index: number) => {
    setAssets(assets.filter((_, i) => i !== index));
    setComparisonResults([]);
  };

  const formatNumber = (num: number | undefined | null) => {
    if (num === null || num === undefined) return 'N/A';
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toLocaleString()}`;
  };

  const navigateToDetail = (asset: ComparisonAsset) => {
    if (asset.asset_type === 'stock') {
      router.push(`/stock/${asset.symbol}`);
    } else {
      router.push(`/crypto/${asset.symbol.toLowerCase()}`);
    }
  };

  const renderComparisonCard = (asset: ComparisonAsset, index: number) => {
    if (asset.error) {
      return (
        <View key={index} style={[styles.comparisonCard, styles.errorCard]}>
          <Text style={styles.cardSymbol}>{asset.symbol}</Text>
          <Text style={styles.errorText}>Error: {asset.error}</Text>
        </View>
      );
    }

    const isStock = asset.asset_type === 'stock';

    return (
      <TouchableOpacity
        key={index}
        style={styles.comparisonCard}
        onPress={() => navigateToDetail(asset)}
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <View>
            <View style={styles.symbolRow}>
              <Text style={styles.cardSymbol}>{asset.symbol}</Text>
              <View style={[
                styles.typeBadge,
                { backgroundColor: isStock ? '#3b82f6' : '#8b5cf6' }
              ]}>
                <Text style={styles.typeBadgeText}>
                  {isStock ? 'Stock' : 'Crypto'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardName}>{asset.name}</Text>
          </View>
          <View style={styles.priceContainer}>
            <Text style={styles.cardPrice}>
              ${asset.current_price?.toLocaleString(undefined, { maximumFractionDigits: 6 })}
            </Text>
            <View style={[
              styles.changeBadge,
              { backgroundColor: (asset.change_percent || 0) >= 0 ? '#10b981' : '#ef4444' }
            ]}>
              <Text style={styles.changeText}>
                {(asset.change_percent || 0) >= 0 ? '+' : ''}{(asset.change_percent || 0).toFixed(2)}%
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Market Cap</Text>
            <Text style={styles.metricValue}>{formatNumber(asset.market_cap)}</Text>
          </View>
          {isStock ? (
            <>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>P/E Ratio</Text>
                <Text style={styles.metricValue}>
                  {asset.pe_ratio?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Beta</Text>
                <Text style={styles.metricValue}>
                  {asset.beta?.toFixed(2) || 'N/A'}
                </Text>
              </View>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>52W High</Text>
                <Text style={styles.metricValue}>
                  ${asset['52w_high']?.toFixed(2) || 'N/A'}
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Rank</Text>
                <Text style={styles.metricValue}>
                  #{asset.market_cap_rank || 'N/A'}
                </Text>
              </View>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>ATH</Text>
                <Text style={styles.metricValue}>
                  ${asset.ath?.toLocaleString() || 'N/A'}
                </Text>
              </View>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>From ATH</Text>
                <Text style={[
                  styles.metricValue,
                  { color: '#ef4444' }
                ]}>
                  {asset.ath_change?.toFixed(2) || 'N/A'}%
                </Text>
              </View>
            </>
          )}
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>YTD Return</Text>
            <Text style={[
              styles.metricValue,
              { color: (asset.ytd_return || 0) >= 0 ? '#10b981' : '#ef4444' }
            ]}>
              {asset.ytd_return ? `${asset.ytd_return >= 0 ? '+' : ''}${asset.ytd_return.toFixed(2)}%` : 'N/A'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Compare</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Add Asset Section */}
        <View style={styles.addSection}>
          <Text style={styles.sectionTitle}>Add Assets to Compare</Text>
          
          <View style={styles.typeSelector}>
            <TouchableOpacity
              style={[
                styles.typeButton,
                newAssetType === 'stock' && styles.typeButtonActive
              ]}
              onPress={() => setNewAssetType('stock')}
            >
              <Ionicons
                name="trending-up"
                size={16}
                color={newAssetType === 'stock' ? '#fff' : '#888'}
              />
              <Text style={[
                styles.typeButtonText,
                newAssetType === 'stock' && styles.typeButtonTextActive
              ]}>Stock</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.typeButton,
                newAssetType === 'crypto' && styles.typeButtonActive
              ]}
              onPress={() => setNewAssetType('crypto')}
            >
              <Ionicons
                name="logo-bitcoin"
                size={16}
                color={newAssetType === 'crypto' ? '#fff' : '#888'}
              />
              <Text style={[
                styles.typeButtonText,
                newAssetType === 'crypto' && styles.typeButtonTextActive
              ]}>Crypto</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder={newAssetType === 'stock' ? 'Enter symbol (e.g., AAPL)' : 'Enter ID (e.g., bitcoin)'}
              placeholderTextColor="#666"
              value={newSymbol}
              onChangeText={setNewSymbol}
              autoCapitalize={newAssetType === 'stock' ? 'characters' : 'none'}
              onSubmitEditing={addAsset}
            />
            <TouchableOpacity style={styles.addButton} onPress={addAsset}>
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Selected Assets */}
          {assets.length > 0 && (
            <View style={styles.selectedAssets}>
              <Text style={styles.selectedLabel}>
                Selected ({assets.length}/5)
              </Text>
              <View style={styles.chipContainer}>
                {assets.map((asset, index) => (
                  <View key={index} style={[
                    styles.chip,
                    { borderColor: asset.asset_type === 'stock' ? '#3b82f6' : '#8b5cf6' }
                  ]}>
                    <Text style={styles.chipText}>
                      {asset.asset_type === 'stock' ? asset.symbol : asset.symbol.toUpperCase()}
                    </Text>
                    <TouchableOpacity onPress={() => removeAsset(index)}>
                      <Ionicons name="close-circle" size={18} color="#888" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Compare Button */}
          {assets.length >= 2 && (
            <TouchableOpacity
              style={styles.compareButton}
              onPress={() => compareMutation.mutate()}
              disabled={compareMutation.isPending}
            >
              {compareMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="git-compare" size={20} color="#fff" />
                  <Text style={styles.compareButtonText}>Compare Assets</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Comparison Results */}
        {comparisonResults.length > 0 && (
          <View style={styles.resultsSection}>
            <Text style={styles.sectionTitle}>Comparison Results</Text>
            {comparisonResults.map((asset, index) => renderComparisonCard(asset, index))}
          </View>
        )}

        {/* Empty State */}
        {assets.length < 2 && comparisonResults.length === 0 && (
          <View style={styles.emptyContainer}>
            <Ionicons name="git-compare-outline" size={64} color="#444" />
            <Text style={styles.emptyTitle}>Compare Assets</Text>
            <Text style={styles.emptySubtitle}>
              Add at least 2 stocks or cryptocurrencies to compare their metrics side by side
            </Text>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  addSection: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    backgroundColor: '#0f172a',
    borderRadius: 8,
    gap: 8,
  },
  typeButtonActive: {
    backgroundColor: '#3b82f6',
  },
  typeButtonText: {
    color: '#888',
    fontWeight: '600',
  },
  typeButtonTextActive: {
    color: '#fff',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 14,
    color: '#fff',
    fontSize: 16,
  },
  addButton: {
    backgroundColor: '#10b981',
    width: 50,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedAssets: {
    marginTop: 16,
  },
  selectedLabel: {
    color: '#888',
    fontSize: 12,
    marginBottom: 8,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  chipText: {
    color: '#fff',
    fontWeight: '600',
  },
  compareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#8b5cf6',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
    gap: 8,
  },
  compareButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultsSection: {
    marginBottom: 20,
  },
  comparisonCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  errorCard: {
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  symbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardSymbol: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  typeBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  cardName: {
    color: '#888',
    fontSize: 13,
    marginTop: 4,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  cardPrice: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  changeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 4,
  },
  changeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricItem: {
    width: '48%',
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 8,
  },
  metricLabel: {
    color: '#888',
    fontSize: 11,
    marginBottom: 4,
  },
  metricValue: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    color: '#ef4444',
    marginTop: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtitle: {
    color: '#888',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});
