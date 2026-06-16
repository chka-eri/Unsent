import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { GestureHandlerRootView, Swipeable } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const STORAGE_KEY = '@Unsent:letters';

type UnsentLetter = {
  id: string;
  to: string;
  body: string;
  date: string;
  sent: boolean;
};

const lightColors = {
  bg: '#FFF8F0',
  surface: 'rgba(255,255,255,0.8)',
  surfaceBorder: 'rgba(212,163,115,0.2)',
  text: '#2D1F1A',
  textSecondary: '#8B7D72',
  primary: '#A63D40',
  primaryLight: '#C4676A',
  primaryGlow: 'rgba(166,61,64,0.12)',
  accent: '#D4A373',
  accentGlow: 'rgba(212,163,115,0.15)',
  danger: '#C4676A',
  dangerBg: 'rgba(196,103,106,0.12)',
  cardShadow: '#A63D40',
  inputBg: 'rgba(166,61,64,0.05)',
  headerBg: '#A63D40',
  modalOverlay: 'rgba(45,31,26,0.5)',
  white: '#FFFFFF',
  labelBg: 'rgba(255,255,255,0.5)',
  seal: '#D4A373',
  sealGlow: 'rgba(212,163,115,0.2)',
  sentBadgeBg: 'rgba(212,163,115,0.15)',
  sentBadgeText: '#B8864A',
} as const;

const darkColors = {
  bg: '#1A1410',
  surface: 'rgba(255,255,255,0.06)',
  surfaceBorder: 'rgba(212,163,115,0.12)',
  text: '#F0E8DE',
  textSecondary: '#A09084',
  primary: '#C4676A',
  primaryLight: '#D98A8D',
  primaryGlow: 'rgba(196,103,106,0.15)',
  accent: '#D4A373',
  accentGlow: 'rgba(212,163,115,0.1)',
  danger: '#D98A8D',
  dangerBg: 'rgba(217,138,141,0.15)',
  cardShadow: '#000000',
  inputBg: 'rgba(255,255,255,0.05)',
  headerBg: '#7A2E30',
  modalOverlay: 'rgba(0,0,0,0.7)',
  white: '#FFFFFF',
  labelBg: 'rgba(255,255,255,0.05)',
  seal: '#D4A373',
  sealGlow: 'rgba(212,163,115,0.12)',
  sentBadgeBg: 'rgba(212,163,115,0.1)',
  sentBadgeText: '#C4986A',
} as const;

function ScaleButton({
  onPress,
  style,
  children,
  haptic,
  ...props
}: {
  onPress?: () => void;
  style?: any;
  children: React.ReactNode;
  haptic?: boolean;
  [key: string]: any;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.93, { damping: 14, stiffness: 250 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 14, stiffness: 250 });
  };

  const handlePress = () => {
    if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
  };

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        {...props}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function SwipeDeleteAction({
  onDelete,
  colors,
}: {
  onDelete: () => void;
  colors: Record<string, string>;
}) {
  return (
    <View style={[swipeStyles.action, { backgroundColor: colors.danger }]}>
      <Pressable
        onPress={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          onDelete();
        }}
        style={swipeStyles.actionButton}
      >
        <MaterialCommunityIcons name="delete-outline" size={22} color={colors.white} />
        <Text style={swipeStyles.actionText}>Delete</Text>
      </Pressable>
    </View>
  );
}

const swipeStyles = StyleSheet.create({
  action: {
    marginLeft: 8,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    width: 88,
    marginBottom: 10,
  },
  actionButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
});

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = date.getHours();
  const mins = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${month} ${day}, ${year} at ${h12}:${mins}${ampm}`;
}

export default function HomeScreen() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const colors = useMemo(() => (isDark ? darkColors : lightColors), [isDark]);

  const [recipient, setRecipient] = useState('');
  const [body, setBody] = useState('');
  const [letters, setLetters] = useState<UnsentLetter[]>([]);
  const [selectedLetter, setSelectedLetter] = useState<UnsentLetter | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored: string | null) => {
      if (stored) setLetters(JSON.parse(stored));
    });
  }, []);

  const persist = useCallback(async (updated: UnsentLetter[]) => {
    setLetters(updated);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }, []);

  const addLetter = () => {
    const trimmedTo = recipient.trim();
    const trimmedBody = body.trim();
    if (!trimmedTo || !trimmedBody) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const letter: UnsentLetter = {
      id: Date.now().toString(),
      to: trimmedTo,
      body: trimmedBody,
      date: new Date().toISOString(),
      sent: false,
    };
    persist([letter, ...letters]);
    setRecipient('');
    setBody('');
  };

  const deleteLetter = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    persist(letters.filter((l) => l.id !== id));
    if (selectedLetter?.id === id) closeModal();
  };

  const toggleSent = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    persist(
      letters.map((l) =>
        l.id === id ? { ...l, sent: !l.sent } : l
      )
    );
    if (selectedLetter?.id === id) {
      setSelectedLetter((prev) => (prev ? { ...prev, sent: !prev.sent } : null));
    }
  };

  const openLetter = (letter: UnsentLetter) => {
    setSelectedLetter(letter);
    setIsModalVisible(true);
  };

  const closeModal = () => {
    setIsModalVisible(false);
    setSelectedLetter(null);
  };

  const hasDraft = recipient.trim().length > 0 && body.trim().length > 0;

  const s = useMemo(
    () => ({
      container: { flex: 1, backgroundColor: colors.bg },
      headerSection: {
        backgroundColor: colors.headerBg,
        paddingTop: 20,
        paddingBottom: 28,
        paddingHorizontal: 24,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        ...Platform.select({
          ios: {
            shadowColor: colors.headerBg,
            shadowOffset: { width: 0, height: 12 },
            shadowOpacity: 0.35,
            shadowRadius: 28,
          },
          android: { elevation: 12 },
        }),
      },
      headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
      headerTitle: { fontSize: 32, fontWeight: '800', color: colors.white, letterSpacing: -0.5 },
      headerSub: { fontSize: 15, color: 'rgba(255,255,255,0.7)', marginTop: 2, fontWeight: '500' },
      headerCircle: {
        position: 'absolute',
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.08)',
      },
      form: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.surfaceBorder,
        borderRadius: 20,
        padding: 18,
        marginTop: -14,
        marginHorizontal: 16,
        ...Platform.select({
          ios: {
            shadowColor: colors.cardShadow,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: isDark ? 0.3 : 0.1,
            shadowRadius: 24,
          },
          android: { elevation: 8 },
        }),
      },
      inputLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 6,
        letterSpacing: 0.3,
      },
      toInput: {
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(166,61,64,0.15)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        color: colors.text,
        backgroundColor: colors.inputBg,
      },
      bodyInput: {
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(166,61,64,0.15)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        minHeight: 100,
        marginTop: 12,
        color: colors.text,
        backgroundColor: colors.inputBg,
        textAlignVertical: 'top',
      },
      addButton: {
        marginTop: 14,
        backgroundColor: colors.primary,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
      },
      addButtonDisabled: { opacity: 0.45 },
      addButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
      letterCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.surfaceBorder,
        borderRadius: 18,
        padding: 16,
        marginBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        ...Platform.select({
          ios: {
            shadowColor: colors.cardShadow,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: isDark ? 0.25 : 0.08,
            shadowRadius: 16,
          },
          android: { elevation: 4 },
        }),
      },
      letterCardSent: {
        borderColor: colors.sealGlow,
        backgroundColor: isDark ? 'rgba(212,163,115,0.05)' : 'rgba(212,163,115,0.06)',
      },
      letterContent: { flex: 1, marginRight: 12 },
      letterTo: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 2 },
      letterToIcon: { color: colors.primary, marginRight: 4 },
      letterDate: {
        fontSize: 11,
        color: colors.textSecondary,
        marginBottom: 4,
      },
      letterPreview: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
      },
      sentBadge: {
        backgroundColor: colors.sentBadgeBg,
        borderRadius: 10,
        paddingVertical: 4,
        paddingHorizontal: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        marginTop: 6,
      },
      sentBadgeText: {
        color: colors.sentBadgeText,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.3,
      },
      modalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: colors.modalOverlay,
      },
      modalCard: {
        backgroundColor: isDark ? 'rgba(26,20,16,0.95)' : 'rgba(255,255,255,0.95)',
        borderWidth: 1,
        borderColor: colors.surfaceBorder,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        padding: 24,
        paddingBottom: Platform.OS === 'ios' ? 40 : 24,
        ...Platform.select({
          ios: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -8 },
            shadowOpacity: 0.15,
            shadowRadius: 32,
          },
          android: { elevation: 16 },
        }),
      },
      modalHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 16,
      },
      modalHeaderText: { fontSize: 22, fontWeight: '800', color: colors.text, flex: 1 },
      modalLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        letterSpacing: 0.5,
        marginBottom: 4,
      },
      modalToValue: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.primary,
        marginBottom: 16,
      },
      modalBodyText: {
        fontSize: 16,
        color: colors.text,
        lineHeight: 26,
      },
      modalDate: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 16,
        fontStyle: 'italic',
      },
      modalActions: { flexDirection: 'row', marginTop: 20, gap: 10 },
      modalButtonPrimary: {
        flex: 1,
        backgroundColor: colors.accent,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
      },
      modalButtonPrimaryText: { color: colors.white, fontWeight: '700', fontSize: 15 },
      modalButtonSecondary: {
        flex: 1,
        backgroundColor: colors.inputBg,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
      },
      modalButtonSecondaryText: { color: colors.text, fontWeight: '600', fontSize: 15 },
      modalDeleteButton: {
        marginTop: 12,
        alignSelf: 'center',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 12,
        backgroundColor: colors.dangerBg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      },
      deleteButtonText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
      emptyIcon: { color: colors.textSecondary, marginBottom: 16 },
      emptyTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        opacity: 0.6,
        marginBottom: 6,
      },
      emptySub: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
      labelBadge: {
        alignSelf: 'flex-start',
        backgroundColor: colors.primaryGlow,
        paddingHorizontal: 12,
        paddingVertical: 3,
        borderRadius: 20,
        marginBottom: 8,
      },
      labelBadgeText: { color: colors.primary, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
      sealButton: {
        backgroundColor: colors.sealGlow,
        borderRadius: 12,
        paddingVertical: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
      },
      sealButtonText: { color: colors.seal, fontWeight: '700', fontSize: 12 },
    }) as const,
    [colors, isDark]
  );

  const renderItem = ({ item, index }: { item: UnsentLetter; index: number }) => (
    <Animated.View entering={FadeInDown.delay(index * 60).springify().damping(16).stiffness(120)}>
      <Swipeable
        renderRightActions={() => (
          <SwipeDeleteAction onDelete={() => deleteLetter(item.id)} colors={colors} />
        )}
        onSwipeableWillOpen={() =>
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        }
      >
        <Pressable
          onPress={() => openLetter(item)}
          style={[s.letterCard, item.sent && s.letterCardSent]}
        >
          <View style={s.letterContent}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="email-outline" size={14} color={colors.primary} style={s.letterToIcon} />
              <Text style={s.letterTo}>{item.sent ? `Sent to ${item.to}` : `To ${item.to}`}</Text>
            </View>
            <Text style={s.letterDate}>{formatDate(item.date)}</Text>
            <Text style={s.letterPreview} numberOfLines={1} ellipsizeMode="tail">
              {item.body}
            </Text>
            {item.sent && (
              <View style={s.sentBadge}>
                <MaterialCommunityIcons name="seal" size={12} color={colors.sentBadgeText} />
                <Text style={s.sentBadgeText}>Sent</Text>
              </View>
            )}
          </View>
          <ScaleButton
            onPress={() => deleteLetter(item.id)}
            style={s.sealButton}
            haptic
          >
            <MaterialCommunityIcons name="delete-outline" size={16} color={colors.danger} />
          </ScaleButton>
        </Pressable>
      </Swipeable>
    </Animated.View>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        <View style={s.headerSection}>
          <View style={[s.headerCircle, { top: -30, right: -20, width: 140, height: 140 }]} />
          <View style={[s.headerCircle, { bottom: -40, left: -30, width: 180, height: 180 }]} />
          <View style={s.headerRow}>
            <MaterialCommunityIcons name="pen" size={28} color={colors.white} />
            <View>
              <Text style={s.headerTitle}>Unsent</Text>
              <Text style={s.headerSub}>Letters never sent</Text>
            </View>
          </View>
        </View>

        <View style={s.form}>
          <View style={s.labelBadge}>
            <Text style={s.labelBadgeText}>NEW LETTER</Text>
          </View>
          <Text style={s.inputLabel}>To</Text>
          <TextInput
            value={recipient}
            onChangeText={setRecipient}
            placeholder="Who is this letter for?"
            placeholderTextColor={colors.textSecondary}
            style={s.toInput}
            maxLength={80}
          />
          <Text style={[s.inputLabel, { marginTop: 12 }]}>Message</Text>
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Write what you never said..."
            placeholderTextColor={colors.textSecondary}
            style={s.bodyInput}
            multiline
            textAlignVertical="top"
          />
          <ScaleButton
            onPress={addLetter}
            style={[s.addButton, !hasDraft && s.addButtonDisabled]}
            haptic
          >
            <MaterialCommunityIcons name="email-fast-outline" size={20} color={colors.white} />
            <Text style={s.addButtonText}>Save as Unsent</Text>
          </ScaleButton>
        </View>

        <FlatList
          data={letters}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Animated.View
              entering={FadeInUp.springify().damping(20).stiffness(120)}
              style={{ alignItems: 'center', paddingTop: 48 }}
            >
              <MaterialCommunityIcons
                name="email-open-outline"
                size={64}
                color={colors.textSecondary}
                style={s.emptyIcon}
              />
              <Text style={s.emptyTitle}>No unsent letters</Text>
              <Text style={s.emptySub}>
                Some words are meant to be written{'\n'}but never sent. Start one above.
              </Text>
            </Animated.View>
          }
          renderItem={renderItem}
        />

        <Modal
          animationType="slide"
          transparent
          visible={isModalVisible}
          onRequestClose={closeModal}
        >
          <View style={s.modalOverlay}>
            <Pressable style={{ flex: 1 }} onPress={closeModal} />
            <Animated.View
              entering={FadeInDown.springify().damping(20).stiffness(150)}
              style={s.modalCard}
            >
              <View style={s.modalHeaderRow}>
                <MaterialCommunityIcons
                  name={selectedLetter?.sent ? 'seal' : 'email-open-outline'}
                  size={22}
                  color={selectedLetter?.sent ? colors.seal : colors.primary}
                />
                <Text style={s.modalHeaderText}>
                  {selectedLetter?.sent ? 'Sent Letter' : 'Unsent Letter'}
                </Text>
                <Pressable onPress={closeModal}>
                  <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>

              <Text style={s.modalLabel}>TO</Text>
              <Text style={s.modalToValue}>{selectedLetter?.to}</Text>

              <Text style={s.modalLabel}>LETTER</Text>
              <Text style={s.modalBodyText}>{selectedLetter?.body}</Text>

              <Text style={s.modalDate}>
                Written {selectedLetter ? formatDate(selectedLetter.date) : ''}
                {selectedLetter?.sent ? ' · Sent' : ' · Unsent'}
              </Text>

              <View style={s.modalActions}>
                <ScaleButton
                  onPress={() => {
                    if (selectedLetter) toggleSent(selectedLetter.id);
                  }}
                  style={[
                    s.modalButtonPrimary,
                    selectedLetter?.sent && { backgroundColor: colors.primary },
                  ]}
                  haptic
                >
                  <MaterialCommunityIcons
                    name={selectedLetter?.sent ? 'email-open-outline' : 'seal'}
                    size={18}
                    color={colors.white}
                  />
                  <Text style={s.modalButtonPrimaryText}>
                    {selectedLetter?.sent ? 'Mark Unsent' : 'Send Now'}
                  </Text>
                </ScaleButton>
                <ScaleButton onPress={closeModal} style={s.modalButtonSecondary}>
                  <MaterialCommunityIcons name="close" size={18} color={colors.text} />
                  <Text style={s.modalButtonSecondaryText}>Close</Text>
                </ScaleButton>
              </View>

              {selectedLetter && (
                <ScaleButton
                  onPress={() => deleteLetter(selectedLetter.id)}
                  style={s.modalDeleteButton}
                  haptic
                >
                  <MaterialCommunityIcons name="delete-outline" size={18} color={colors.danger} />
                  <Text style={s.deleteButtonText}>Delete Letter</Text>
                </ScaleButton>
              )}
            </Animated.View>
          </View>
        </Modal>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
