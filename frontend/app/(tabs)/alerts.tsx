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

interface PriceAlert {
  id: string;
  symbol: string;
  name: string;
  asset_type: string;
  target_price: number;
  condition: string;
  current_price_at_creation: number;
  current_price: number;
  is_triggered: boolean;
  triggered_at: string | null;
  distance_percent: number;
  created_at: string;
}

export default function AlertsScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [formData, setFormData] = useState({
    symbol: '',
    name: '',
    asset_type: 'stock',
    target_price: '',
    condition: 'above',
  });

  const { data: alerts, isLoading, refetch, isRefetching } = useQuery<PriceAlert[]>({
    queryKey: ['alerts'],
    queryFn: async () => {
      const response = await fetch(`${API_URL}/api/alerts`);
      if (!response.ok) throw new Error('Failed to fetch alerts');
      return response.json();
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const createMutation = useMutation({
    mutationFn: async (alert: any) => {
      const response = await fetch(`${API_URL}/api/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alert),
      });
      if (!response.ok) throw new Error('Failed to create alert');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      setModalVisible(false);
      resetForm();
      Alert.alert('Success', 'Price alert created!');
    },
    onError: (error: Error) => {
      Alert.alert('Error', error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`${API_URL}/api/alerts/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete alert');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  const resetForm = () => {
    setFormData({
      symbol: '',
      name: '',
      asset_type: 'stock',
      target_price: '',
      condition: 'above',
    });
  };

  const handleCreateAlert = async () => {
    if (!formData.symbol || !formData.target_price) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    // Get current price first
    try {
      let currentPrice = 0;
      if (formData.asset_type === 'stock') {
        const response = await fetch(`${API_URL}/api/stock/${formData.symbol.toUpperCase()}`);
        if (response.ok) {
          const data = await response.json();
          currentPrice = data.current_price;
        }
      } else {
        const response = await fetch(`${API_URL}/api/crypto/${formData.symbol.toLowerCase()}`);
        if (response.ok) {
          const data = await response.json();
          currentPrice = data.current_price;
        }
      }

      createMutation.mutate({
        symbol: formData.symbol.toUpperCase(),
        name: formData.name || formData.symbol.toUpperCase(),
        asset_type: formData.asset_type,
        target_price: parseFloat(formData.target_price),
        condition: formData.condition,
        current_price: currentPrice,
      });
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch current price');
    }
  };

  const handleDelete = (alert: PriceAlert) => {
    Alert.alert(
      'Delete Alert',
      `Remove alert for ${alert.symbol}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(alert.id),
        },
      ]
    );
  };

  const navigateToDetail = (alert: PriceAlert) => {
    if (alert.asset_type === 'stock') {
      router.push(`/stock/${alert.symbol}`);
    } else {
      router.push(`/crypto/${alert.symbol.toLowerCase()}`);
    }
  };

  const activeAlerts = alerts?.filter(a => !a.is_triggered) || [];
  const triggeredAlerts = alerts?.filter(a => a.is_triggered) || [];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Price Alerts</Text>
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
          <Text style={styles.loadingText}>Loading alerts...</Text>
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
          {/* Active Alerts */}
          <Text style={styles.sectionTitle}>
            Active Alerts ({activeAlerts.length})
          </Text>

          {activeAlerts.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="notifications-outline" size={48} color="#444" />
              <Text style={styles.emptyTitle}>No active alerts</Text>
              <Text style={styles.emptySubtitle}>
                Create alerts to get notified when prices reach your targets
              </Text>
            </View>
          ) : (
            activeAlerts.map((alert) => (
              <TouchableOpacity
                key={alert.id}
                style={styles.alertCard}
                onPress={() => navigateToDetail(alert)}
                activeOpacity={0.7}
              >
                <View style={styles.alertHeader}>
                  <View style={styles.alertInfo}>
                    <View style={styles.alertSymbolRow}>
                      <Text style={styles.alertSymbol}>{alert.symbol}</Text>
                      <View style={[
                        styles.typeBadge,
                        { backgroundColor: alert.asset_type === 'stock' ? '#3b82f6' : '#8b5cf6' }
                      ]}>
                        <Text style={styles.typeBadgeText}>
                          {alert.asset_type === 'stock' ? 'Stock' : 'Crypto'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.alertName}>{alert.name}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleDelete(alert)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="trash-outline" size={18} color="#ef4444" />
                  </TouchableOpacity>
                </View>

                <View style={styles.alertDetails}>
                  <View style={styles.priceRow}>
                    <View>
                      <Text style={styles.priceLabel}>Current Price</Text>
                      <Text style={styles.priceValue}>
                        ${alert.current_price.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                      </Text>
                    </View>
                    <View style={styles.arrowContainer}>
                      <Ionicons
                        name={alert.condition === 'above' ? 'arrow-up-circle' : 'arrow-down-circle'}
                        size={24}
                        color={alert.condition === 'above' ? '#10b981' : '#ef4444'}
                      />
                    </View>
                    <View style={styles.targetContainer}>
                      <Text style={styles.priceLabel}>Target</Text>
                      <Text style={styles.targetValue}>
                        ${alert.target_price.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.distanceContainer}>
                    <Text style={styles.distanceText}>
                      {Math.abs(alert.distance_percent).toFixed(2)}% {alert.distance_percent > 0 ? 'away' : 'past target'}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}

          {/* Triggered Alerts */}
          {triggeredAlerts.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { marginTop: 24 }]}>
                Triggered ({triggeredAlerts.length})
              </Text>
              {triggeredAlerts.map((alert) => (
                <View key={alert.id} style={[styles.alertCard, styles.triggeredCard]}>
                  <View style={styles.alertHeader}>
                    <View style={styles.alertInfo}>
                      <View style={styles.alertSymbolRow}>
                        <Text style={styles.alertSymbol}>{alert.symbol}</Text>
                        <View style={styles.triggeredBadge}>
                          <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                          <Text style={styles.triggeredBadgeText}>Triggered</Text>
                        </View>
                      </View>
                      <Text style={styles.alertName}>
                        Target: ${alert.target_price.toLocaleString()} ({alert.condition})
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDelete(alert)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="close-circle" size={20} color="#888" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </>
          )}

          <View style={{ height: 20 }} />
        </ScrollView>
      )}

      {/* Create Alert Modal */}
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
              <Text style={styles.modalTitle}>Create Alert</Text>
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
                placeholder={formData.asset_type === 'stock' ? 'e.g., AAPL' : 'e.g., bitcoin'}
                placeholderTextColor="#666"
                value={formData.symbol}
                onChangeText={(text) => setFormData({ ...formData, symbol: text })}
                autoCapitalize={formData.asset_type === 'stock' ? 'characters' : 'none'}
              />

              <Text style={styles.inputLabel}>Name (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Apple Inc."
                placeholderTextColor="#666"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
              />

              <Text style={styles.inputLabel}>Alert Condition</Text>
              <View style={styles.conditionSelector}>
                <TouchableOpacity
                  style={[
                    styles.conditionButton,
                    formData.condition === 'above' && styles.conditionButtonAbove
                  ]}
                  onPress={() => setFormData({ ...formData, condition: 'above' })}
                >
                  <Ionicons
                    name="arrow-up"
                    size={18}
                    color={formData.condition === 'above' ? '#fff' : '#888'}
                  />
                  <Text style={[
                    styles.conditionText,
                    formData.condition === 'above' && styles.conditionTextActive
                  ]}>Price Above</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.conditionButton,
                    formData.condition === 'below' && styles.conditionButtonBelow
                  ]}
                  onPress={() => setFormData({ ...formData, condition: 'below' })}
                >
                  <Ionicons
                    name="arrow-down"
                    size={18}
                    color={formData.condition === 'below' ? '#fff' : '#888'}
                  />
                  <Text style={[
                    styles.conditionText,
                    formData.condition === 'below' && styles.conditionTextActive
                  ]}>Price Below</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Target Price (USD) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., 200.00"
                placeholderTextColor="#666"
                value={formData.target_price}
                onChangeText={(text) => setFormData({ ...formData, target_price: text })}
                keyboardType="decimal-pad"
              />

              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleCreateAlert}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Create Alert</Text>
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
    backgroundColor: '#f59e0b',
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
  alertCard: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  triggeredCard: {
    opacity: 0.6,
  },
  alertHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  alertInfo: {
    flex: 1,
  },
  alertSymbolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertSymbol: {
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
  triggeredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  triggeredBadgeText: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: '600',
  },
  alertName: {
    color: '#888',
    fontSize: 13,
    marginTop: 2,
  },
  alertDetails: {
    marginTop: 12,
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 12,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    color: '#888',
    fontSize: 11,
    marginBottom: 4,
  },
  priceValue: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  arrowContainer: {
    paddingHorizontal: 16,
  },
  targetContainer: {
    alignItems: 'flex-end',
  },
  targetValue: {
    color: '#f59e0b',
    fontSize: 16,
    fontWeight: '600',
  },
  distanceContainer: {
    marginTop: 12,
    alignItems: 'center',
  },
  distanceText: {
    color: '#888',
    fontSize: 12,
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
  conditionSelector: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  conditionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    borderRadius: 8,
    gap: 8,
  },
  conditionButtonAbove: {
    backgroundColor: '#10b981',
  },
  conditionButtonBelow: {
    backgroundColor: '#ef4444',
  },
  conditionText: {
    color: '#888',
    fontWeight: '600',
  },
  conditionTextActive: {
    color: '#fff',
  },
  submitButton: {
    backgroundColor: '#f59e0b',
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
