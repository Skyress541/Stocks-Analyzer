import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface TrendingStock {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_percent: number;
}

interface TrendingCrypto {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change_percent: number;
  image: string;
}

interface SearchResult {
  symbol: string;
  name: string;
  asset_type: string;
  exchange?: string;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'stocks' | 'crypto'>('stocks');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  // Fetch trending data
  const { data: trendingData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['trending'],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/trending`);
      if (!response.ok) throw new Error('Failed to fetch trending');
      return response.json();
    },
  });

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    
    setIsSearching(true);
    try {
      const response = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(searchQuery)}`);
      if (response.ok) {
        const data = await response.json();
        setSearchResults(data);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery]);

  const navigateToDetail = (item: SearchResult | TrendingStock | TrendingCrypto, type: 'stock' | 'crypto') => {
    if (type === 'stock') {
      router.push(`/stock/${(item as TrendingStock).symbol || (item as SearchResult).symbol}`);
    } else {
      const cryptoItem = item as TrendingCrypto;
      router.push(`/crypto/${cryptoItem.id || (item as SearchResult).symbol.toLowerCase()}`);
    }
  };

  const renderStockCard = (stock: TrendingStock) => (
    <TouchableOpacity
      key={stock.symbol}
      style={styles.card}
      onPress={() => navigateToDetail(stock, 'stock')}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.symbolContainer}>
          <Text style={styles.symbol}>{stock.symbol}</Text>
          <Text style={styles.name} numberOfLines={1}>{stock.name}</Text>
        </View>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>${stock.price.toLocaleString()}</Text>
          <View style={[
            styles.changeContainer,
            { backgroundColor: stock.change_percent >= 0 ? '#10b981' : '#ef4444' }
          ]}>
            <Ionicons
              name={stock.change_percent >= 0 ? 'arrow-up' : 'arrow-down'}
              size={12}
              color="white"
            />
            <Text style={styles.changeText}>
              {Math.abs(stock.change_percent).toFixed(2)}%
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  const renderCryptoCard = (crypto: TrendingCrypto) => (
    <TouchableOpacity
      key={crypto.id}
      style={styles.card}
      onPress={() => navigateToDetail(crypto, 'crypto')}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.symbolContainer}>
          <Text style={styles.symbol}>{crypto.symbol}</Text>
          <Text style={styles.name} numberOfLines={1}>{crypto.name}</Text>
        </View>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>${crypto.price.toLocaleString(undefined, { maximumFractionDigits: 6 })}</Text>
          <View style={[
            styles.changeContainer,
            { backgroundColor: crypto.change_percent >= 0 ? '#10b981' : '#ef4444' }
          ]}>
            <Ionicons
              name={crypto.change_percent >= 0 ? 'arrow-up' : 'arrow-down'}
              size={12}
              color="white"
            />
            <Text style={styles.changeText}>
              {Math.abs(crypto.change_percent).toFixed(2)}%
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  const renderSearchResult = (result: SearchResult) => (
    <TouchableOpacity
      key={`${result.symbol}-${result.asset_type}`}
      style={styles.searchResultItem}
      onPress={() => navigateToDetail(result, result.asset_type as 'stock' | 'crypto')}
    >
      <View style={styles.searchResultLeft}>
        <View style={[
          styles.assetTypeBadge,
          { backgroundColor: result.asset_type === 'stock' ? '#3b82f6' : '#8b5cf6' }
        ]}>
          <Text style={styles.assetTypeText}>
            {result.asset_type === 'stock' ? 'Stock' : 'Crypto'}
          </Text>
        </View>
        <View>
          <Text style={styles.searchSymbol}>{result.symbol}</Text>
          <Text style={styles.searchName} numberOfLines={1}>{result.name}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#666" />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Stock Analyzer</Text>
        <TouchableOpacity
          style={styles.watchlistButton}
          onPress={() => router.push('/watchlist')}
        >
          <Ionicons name="bookmarks" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Ionicons name="search" size={20} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search stocks or crypto..."
            placeholderTextColor="#666"
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => { setSearchQuery(''); setSearchResults([]); }}>
              <Ionicons name="close-circle" size={20} color="#666" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
          {isSearching ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.searchButtonText}>Search</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Search Results */}
      {searchResults.length > 0 && (
        <View style={styles.searchResults}>
          <Text style={styles.sectionTitle}>Search Results</Text>
          {searchResults.map(renderSearchResult)}
        </View>
      )}

      {/* Tabs */}
      {searchResults.length === 0 && (
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'stocks' && styles.activeTab]}
            onPress={() => setActiveTab('stocks')}
          >
            <Ionicons
              name="trending-up"
              size={18}
              color={activeTab === 'stocks' ? '#3b82f6' : '#666'}
            />
            <Text style={[styles.tabText, activeTab === 'stocks' && styles.activeTabText]}>
              Stocks
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'crypto' && styles.activeTab]}
            onPress={() => setActiveTab('crypto')}
          >
            <Ionicons
              name="logo-bitcoin"
              size={18}
              color={activeTab === 'crypto' ? '#8b5cf6' : '#666'}
            />
            <Text style={[styles.tabText, activeTab === 'crypto' && styles.activeTabText]}>
              Crypto
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Content */}
      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#3b82f6"
          />
        }
      >
        {searchResults.length === 0 && (
          <>
            <Text style={styles.sectionTitle}>
              {activeTab === 'stocks' ? 'Trending Stocks' : 'Top Cryptocurrencies'}
            </Text>
            
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={styles.loadingText}>Loading market data...</Text>
              </View>
            ) : (
              <View style={styles.cardList}>
                {activeTab === 'stocks'
                  ? trendingData?.stocks?.map(renderStockCard)
                  : trendingData?.crypto?.map(renderCryptoCard)}
              </View>
            )}
          </>
        )}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  watchlistButton: {
    padding: 8,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
  },
  searchContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
    gap: 12,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    paddingHorizontal: 16,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    paddingVertical: 14,
  },
  searchButton: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  searchResults: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1a1a1a',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  searchResultLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  assetTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  assetTypeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  searchSymbol: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  searchName: {
    color: '#888',
    fontSize: 12,
    maxWidth: 200,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
    gap: 12,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    gap: 8,
  },
  activeTab: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  tabText: {
    color: '#666',
    fontWeight: '600',
  },
  activeTabText: {
    color: '#3b82f6',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 16,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    color: '#666',
    marginTop: 12,
  },
  cardList: {
    gap: 12,
  },
  card: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  symbolContainer: {
    flex: 1,
  },
  symbol: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  name: {
    color: '#888',
    fontSize: 13,
    marginTop: 2,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  price: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  changeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 4,
    gap: 4,
  },
  changeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
