import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface PortfolioHolding {
  id: string;
  symbol: string;
  name: string;
  asset_type: string;
  quantity: number;
  buy_price: number;
  buy_date: string;
  current_price: number;
  current_value: number;
  cost_basis: number;
  profit_loss: number;
  profit_loss_percent: number;
  notes: string | null;
}

interface PortfolioSummary {
  total_value: number;
  total_cost: number;
  total_profit_loss: number;
  total_profit_loss_percent: number;
  holdings_count: number;
  top_gainers: { symbol: string; profit_loss_percent: number }[];
  top_losers: { symbol: string; profit_loss_percent: number }[];
}

export default function PortfolioScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [formData, setFormData] = useState({
    symbol: '',
    name: '',
    asset_type: 'stock',
    quantity: '',
    buy_price: '',
    notes: '',
  });

  const { data, isLoading, refetch, isRefetching } = useQuery<{
    holdings: PortfolioHolding[];
    summary: PortfolioSummary;
  }>({
    queryKey: ['portfolio'],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/portfolio`);
      if (!response.ok) throw new Error('Failed to fetch portfolio');
      return response.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async (holding: any) => {
      const response = await fetch(`${API_URL}/api/portfolio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(holding),
      });
      if (!response.ok) throw new Error('Failed to add holding');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      setModalVisible(false);
      resetForm();
      Alert.alert('Success', 'Holding added to portfolio!');
    },
    onError: (error: Error) => {
      Alert.alert('Error', error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`${API_URL}/api/portfolio/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
    },
  });

  const resetForm = () => {
    setFormData({
      symbol: '',
      name: '',
      asset_type: 'stock',
      quantity: '',
      buy_price: '',
      notes: '',
    });
  };

  const handleAddHolding = () => {
    if (!formData.symbol || !formData.quantity || !formData.buy_price) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    addMutation.mutate({
      symbol: formData.symbol.toUpperCase(),
      name: formData.name || formData.symbol.toUpperCase(),
      asset_type: formData.asset_type,
      quantity: parseFloat(formData.quantity),
      buy_price: parseFloat(formData.buy_price),
      buy_date: new Date().toISOString(),
      notes: formData.notes || null,
    });
  };

  const handleDelete = (holding: PortfolioHolding) => {
    Alert.alert(
      'Delete Holding',
      `Remove ${holding.symbol} from portfolio?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(holding.id),
        },
      ]
    );
  };

  const navigateToDetail = (holding: PortfolioHolding) => {
    if (holding.asset_type === 'stock') {
      router.push(`/stock/${holding.symbol}`);
    } else {
      router.push(`/crypto/${holding.symbol.toLowerCase()}`);
    }
  };

  const formatCurrency = (num: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    }).format(num);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Portfolio</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setModalVisible(true)}
        >
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#3b82f6" />
          <Text style={styles.loadingText}>Loading portfolio...</Text>
        </View>
      ) : (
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
          {/* Summary Card */}
          {data?.summary && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Total Value</Text>
              <Text style={styles.summaryValue}>
                {formatCurrency(data.summary.total_value)}
              </Text>
              <View style={styles.summaryRow}>
                <View>
                  <Text style={styles.summarySubLabel}>Total P&L</Text>
                  <Text style={[
                    styles.summaryPL,
                    { color: data.summary.total_profit_loss >= 0 ? '#10b981' : '#ef4444' }
                  ]}>
                    {formatCurrency(data.summary.total_profit_loss)}
                    {' '}({data.summary.total_profit_loss_percent >= 0 ? '+' : ''}
                    {data.summary.total_profit_loss_percent.toFixed(2)}%)
                  </Text>
                </View>
                <View style={styles.summaryRight}>
                  <Text style={styles.summarySubLabel}>Cost Basis</Text>
                  <Text style={styles.summarySubValue}>
                    {formatCurrency(data.summary.total_cost)}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Holdings */}
          <Text style={styles.sectionTitle}>
            Holdings ({data?.holdings?.length || 0})
          </Text>

          {!data?.holdings || data.holdings.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="pie-chart-outline" size={48} color="#444" />
              <Text style={styles.emptyTitle}>No holdings yet</Text>
              <Text style={styles.emptySubtitle}>
                Add your first investment to start tracking
              </Text>
            </View>
          ) : (
            data.holdings.map((holding) => (
              <TouchableOpacity
                key={holding.id}
                style={styles.holdingCard}
                onPress={() => navigateToDetail(holding)}
                activeOpacity={0.7}
              >
                <View style={styles.holdingHeader}>
                  <View style={styles.holdingInfo}>
                    <View style={styles.holdingSymbolRow}>
                      <Text style={styles.holdingSymbol}>{holding.symbol}</Text>
                      <View style={[
                        styles.typeBadge,
                        { backgroundColor: holding.asset_type === 'stock' ? '#3b82f6' : '#8b5cf6' }
                      ]}>
                        <Text style={styles.typeBadgeText}>
                          {holding.asset_type === 'stock' ? 'Stock' : 'Crypto'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.holdingName}>{holding.name}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleDelete(holding)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="trash-outline" size={18} color="#ef4444" />
                  </TouchableOpacity>
                </View>

                <View style={styles.holdingDetails}>
                  <View style={styles.detailColumn}>
                    <Text style={styles.detailLabel}>Quantity</Text>
                    <Text style={styles.detailValue}>{holding.quantity}</Text>
                  </View>
                  <View style={styles.detailColumn}>
                    <Text style={styles.detailLabel}>Avg Cost</Text>
                    <Text style={styles.detailValue}>
                      ${holding.buy_price.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.detailColumn}>
                    <Text style={styles.detailLabel}>Current</Text>
                    <Text style={styles.detailValue}>
                      ${holding.current_price.toFixed(2)}
                    </Text>
                  </View>
                </View>

                <View style={styles.holdingFooter}>
                  <View>
                    <Text style={styles.footerLabel}>Value</Text>
                    <Text style={styles.footerValue}>
                      {formatCurrency(holding.current_value)}
                    </Text>
                  </View>
                  <View style={styles.plContainer}>
                    <Text style={[
                      styles.plValue,
                      { color: holding.profit_loss >= 0 ? '#10b981' : '#ef4444' }
                    ]}>
                      {holding.profit_loss >= 0 ? '+' : ''}
                      {formatCurrency(holding.profit_loss)}
                    </Text>
                    <View style={[
                      styles.plBadge,
                      { backgroundColor: holding.profit_loss_percent >= 0 ? '#10b981' : '#ef4444' }
                    ]}>
                      <Ionicons
                        name={holding.profit_loss_percent >= 0 ? 'arrow-up' : 'arrow-down'}
                        size={12}
                        color="#fff"
                      />
                      <Text style={styles.plBadgeText}>
                        {Math.abs(holding.profit_loss_percent).toFixed(2)}%
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}

          <View style={{ height: 20 }} />
        </ScrollView>
      )}

      {/* Add Holding Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Holding</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.typeSelector}>
                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    formData.asset_type === 'stock' && styles.typeButtonActive
                  ]}
                  onPress={() => setFormData({ ...formData, asset_type: 'stock' })}
                >
                  <Text style={[
                    styles.typeButtonText,
                    formData.asset_type === 'stock' && styles.typeButtonTextActive
                  ]}>Stock</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    formData.asset_type === 'crypto' && styles.typeButtonActive
                  ]}
                  onPress={() => setFormData({ ...formData, asset_type: 'crypto' })}
                >
                  <Text style={[
                    styles.typeButtonText,
                    formData.asset_type === 'crypto' && styles.typeButtonTextActive
                  ]}>Crypto</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Symbol *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., AAPL or bitcoin"
                placeholderTextColor="#666"
                value={formData.symbol}
                onChangeText={(text) => setFormData({ ...formData, symbol: text })}
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Apple Inc."
                placeholderTextColor="#666"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
              />

              <Text style={styles.inputLabel}>Quantity *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., 10"
                placeholderTextColor="#666"
                value={formData.quantity}
                onChangeText={(text) => setFormData({ ...formData, quantity: text })}
                keyboardType="decimal-pad"
              />

              <Text style={styles.inputLabel}>Buy Price (USD) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., 150.00"
                placeholderTextColor="#666"
                value={formData.buy_price}
                onChangeText={(text) => setFormData({ ...formData, buy_price: text })}
                keyboardType="decimal-pad"
              />

              <Text style={styles.inputLabel}>Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Optional notes..."
                placeholderTextColor="#666"
                value={formData.notes}
                onChangeText={(text) => setFormData({ ...formData, notes: text })}
                multiline
                numberOfLines={3}
              />

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleAddHolding}
                disabled={addMutation.isPending}
              >
                {addMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Add to Portfolio</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  addButton: {
    backgroundColor: '#3b82f6',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#888',
    marginTop: 16,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  summaryCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  summaryLabel: {
    color: '#888',
    fontSize: 14,
  },
  summaryValue: {
    color: '#fff',
    fontSize: 32,
    fontWeight: 'bold',
    marginVertical: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  summarySubLabel: {
    color: '#888',
    fontSize: 12,
  },
  summaryPL: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summarySubValue: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtitle: {
    color: '#888',
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  holdingCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  holdingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  holdingInfo: {
    flex: 1,
  },
  holdingSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holdingSymbol: {
    color: '#fff',
    fontSize: 18,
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
  holdingName: {
    color: '#888',
    fontSize: 13,
    marginTop: 2,
  },
  holdingDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  detailColumn: {
    alignItems: 'center',
  },
  detailLabel: {
    color: '#888',
    fontSize: 11,
    marginBottom: 4,
  },
  detailValue: {
    color: '#fff',
    fontWeight: '600',
  },
  holdingFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerLabel: {
    color: '#888',
    fontSize: 12,
  },
  footerValue: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  plContainer: {
    alignItems: 'flex-end',
  },
  plValue: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  plBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  plBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  typeSelector: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    borderRadius: 8,
    alignItems: 'center',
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
  inputLabel: {
    color: '#888',
    fontSize: 14,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 14,
    color: '#fff',
    fontSize: 16,
    marginBottom: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
