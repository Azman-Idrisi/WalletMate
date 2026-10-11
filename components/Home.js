import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StatusBar,
  Image,
  TextInput,
  Pressable,
  ScrollView,
  Alert,
  Animated,
  Modal,
  LayoutAnimation,
  AccessibilityInfo,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import { PanGestureHandler, State } from "react-native-gesture-handler";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import SecureStorage from "../utils/SecureStorage";

import Welcome from "./Welcome";
import InvalidModal from "./InvalidModal";
import { CARD_SKINS, FLAGS } from "../constants";
import { TYPE, CARD_INK, CARD_MICRO } from "../constants/typography";

// Same palette as AddCard: derived from the app background (#101026), accent is the app's green.
const ACCENT = "#00c851";
const DANGER = "#e5484d";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const SHEET = "#17172f";
const CTA_INK = "#04210e";

// Revealed details mask themselves again after this long
const AUTO_HIDE_MS = 30000;

const GESTURES = [
  { icon: "gesture-tap", label: "Tap to unlock" },
  { icon: "gesture-swipe-right", label: "Edit" },
  { icon: "gesture-swipe-left", label: "Delete" },
];

// Saved cards hold require() asset ids, which change between app builds.
// Re-resolve skin and brand from the bundled lists by their stable id/name so updates never show a stale image.
const normalizeCard = (card) => ({
  ...card,
  skin: CARD_SKINS.find((s) => s.id === card.skin?.id) || null,
  flag: FLAGS.find((f) => f.name === card.flag?.name) || null,
});

const maskCardNumberShowLast4 = (cardNumber) => {
  const digits = (cardNumber || "").replace(/\D/g, "");
  if (!digits) return "";
  const maskedLen = Math.max(digits.length - 4, 0);
  const masked = "•".repeat(maskedLen) + digits.slice(-4);
  return masked.replace(/(.{4})/g, "$1 ").trim();
};

const lastFour = (cardNumber) => (cardNumber || "").replace(/\D/g, "").slice(-4);

// A detail on the card face: tapping copies it once the card is revealed.
// While masked it stays inert so the tap falls through to the card and unlocks it.
const CardField = ({ revealed, onCopy, value, label, children }) =>
  revealed ? (
    <Pressable
      onPress={() => onCopy(value, label)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Copy ${label.toLowerCase()}`}
    >
      {children}
    </Pressable>
  ) : (
    <View>{children}</View>
  );

// Swipe left to delete, right to edit. The colored panel behind only appears while dragging,
// and releasing past the threshold springs the card home before the action runs.
const SwipeableCard = ({ width, height, onSwipeLeft, onSwipeRight, children }) => {
  const translateX = useRef(new Animated.Value(0)).current;
  const maxDrag = width * 0.4;
  const threshold = width * 0.25;

  const dragX = translateX.interpolate({
    inputRange: [-maxDrag, maxDrag],
    outputRange: [-maxDrag, maxDrag],
    extrapolate: "clamp",
  });
  const deleteOpacity = translateX.interpolate({
    inputRange: [-threshold, -8, 0],
    outputRange: [1, 0.6, 0],
    extrapolate: "clamp",
  });
  const editOpacity = translateX.interpolate({
    inputRange: [0, 8, threshold],
    outputRange: [0, 0.6, 1],
    extrapolate: "clamp",
  });

  const onGestureEvent = Animated.event([{ nativeEvent: { translationX: translateX } }], {
    useNativeDriver: true,
  });

  const onHandlerStateChange = ({ nativeEvent }) => {
    if (nativeEvent.state !== State.END && nativeEvent.state !== State.CANCELLED) return;
    const { translationX } = nativeEvent;
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 120,
      friction: 9,
    }).start();
    if (nativeEvent.state !== State.END) return;
    if (translationX < -threshold) onSwipeLeft();
    else if (translationX > threshold) onSwipeRight();
  };

  // Inset a few px so the panels can never peek past the card edge at rest
  const panel = {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 3,
    right: 3,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 28,
    gap: 8,
  };

  return (
    <View style={{ width, height }}>
      <Animated.View
        pointerEvents="none"
        style={{ ...panel, backgroundColor: ACCENT, justifyContent: "flex-start", opacity: editOpacity }}
      >
        <MaterialCommunityIcons name="pencil-outline" size={22} color={CTA_INK} />
        <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, color: CTA_INK }}>
          Edit
        </Text>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{ ...panel, backgroundColor: DANGER, justifyContent: "flex-end", opacity: deleteOpacity }}
      >
        <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, color: "#ffffff" }}>
          Delete
        </Text>
        <MaterialCommunityIcons name="trash-can-outline" size={22} color="#ffffff" />
      </Animated.View>

      <PanGestureHandler
        onGestureEvent={onGestureEvent}
        onHandlerStateChange={onHandlerStateChange}
        activeOffsetX={[-12, 12]}
        failOffsetY={[-10, 10]}
      >
        <Animated.View style={{ transform: [{ translateX: dragX }] }}>{children}</Animated.View>
      </PanGestureHandler>
    </View>
  );
};

// Brand art ships as card-shaped badges, but some files (RuPay) pad the badge inside a square canvas.
// Crop every source to the badge's own aspect so all brands render at the same visual size.
const BADGE_W = 60;
const BADGE_ASPECT = 1.586;
const BrandBadge = ({ source, size = BADGE_W }) => {
  const { width = 1, height = 1 } = Image.resolveAssetSource(source) || {};
  const boxH = Math.round(size / BADGE_ASPECT);
  const imgH = Math.round(size / (width / height));
  return (
    <View
      style={{
        width: size,
        height: boxH,
        borderRadius: size > 40 ? 6 : 4,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Image source={source} style={{ width: size, height: imgH }} resizeMode="stretch" />
    </View>
  );
};

// Compact identity row for the delete warning: shows exactly which card is about to go
const CardSummary = ({ card }) => (
  <View
    className="flex-row items-center rounded-[14px] gap-3"
    style={{ padding: 12, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
  >
    <View
      style={{
        width: 44,
        height: 28,
        borderRadius: 5,
        overflow: "hidden",
        backgroundColor: card.skin?.image ? "#101026" : card.color?.color || "#49475b",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.14)",
      }}
    >
      {card.skin?.image && (
        <Image source={card.skin.image} style={{ width: 44, height: 28 }} resizeMode="cover" />
      )}
    </View>
    <View className="flex-1">
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ ...TYPE.cardValue, color: "#ffffff" }}>
        {(card.name || "Card").toUpperCase()}
      </Text>
      <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.cardValue, fontSize: 13, color: MUTED }}>
        •••• {lastFour(card.cardNumber)}
      </Text>
    </View>
    {card.flag?.image && <BrandBadge source={card.flag.image} size={38} />}
  </View>
);

// The card face. Layout and type tokens mirror the AddCard live preview so a saved card looks like what was built.
const WalletCard = ({ item, index, width, height, revealed, onPress, onCopy, onLongPress }) => {
  const skinImage = item.skin?.image;
  const numberText = revealed ? item.cardNumber : maskCardNumberShowLast4(item.cardNumber);
  const expiryText = revealed ? item.validThru : (item.validThru || "").replace(/\d/g, "•");
  const cvvText = revealed ? item.cvv : (item.cvv || "").replace(/\d/g, "•");

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={600}
      accessibilityRole="button"
      accessibilityLabel={`${item.name || "Card"}, ending in ${lastFour(item.cardNumber)}`}
      accessibilityHint={
        revealed
          ? "Tap a detail to copy it. Swipe right to edit, left to delete"
          : "Tap to unlock card details"
      }
      style={{
        width,
        height,
        borderRadius: 18,
        // Skinned cards keep a saved color too (AddCard defaults to Claret); painting it under the art
        // bled a red rim around every skin, so a skin sits on the screen navy instead.
        // Without a skin, the card uses its own color, never a dark placeholder.
        backgroundColor: skinImage ? "#101026" : item.color?.color || "#49475b",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.35,
        shadowRadius: 18,
        elevation: 8,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 18,
          overflow: "hidden",
        }}
      >
        {skinImage && (
          <Image source={skinImage} style={{ position: "absolute", width, height }} resizeMode="cover" />
        )}
        <Svg width={width} height={height} style={{ position: "absolute" }}>
          <Defs>
            <LinearGradient id={`sheen${index}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
              <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
              <Stop offset="1" stopColor="#000000" stopOpacity="0.22" />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#sheen${index})`} />
        </Svg>

        <View className="flex-1 justify-between" style={{ paddingHorizontal: 20, paddingVertical: 16 }}>
          <View className="flex-row items-center justify-between" style={{ height: 38 }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              style={{ ...TYPE.cardValue, ...CARD_INK, flex: 1, marginRight: 12 }}
            >
              {(item.name || "").toUpperCase()}
            </Text>
            {item.flag?.image && <BrandBadge source={item.flag.image} />}
          </View>

          <View className="flex-row items-center gap-2">
            <MaterialCommunityIcons name="integrated-circuit-chip" size={32} color="#e9d8a6" />
            <MaterialCommunityIcons name="contactless-payment" size={20} color="rgba(255,255,255,0.85)" />
          </View>

          <CardField
            revealed={revealed}
            onCopy={onCopy}
            value={(item.cardNumber || "").replace(/\s/g, "")}
            label="Card number"
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.15}
              style={{ ...TYPE.cardNumber, ...CARD_INK, fontSize: Math.round(width * 0.064) }}
            >
              {numberText}
            </Text>
          </CardField>

          <View className="flex-row items-end gap-8">
            <CardField revealed={revealed} onCopy={onCopy} value={item.validThru} label="Expiry date">
              <Text maxFontSizeMultiplier={1.15} style={CARD_MICRO}>VALID THRU</Text>
              <Text maxFontSizeMultiplier={1.15} style={{ ...TYPE.cardValue, ...CARD_INK }}>
                {expiryText}
              </Text>
            </CardField>
            <CardField revealed={revealed} onCopy={onCopy} value={item.cvv} label="Security code">
              <Text maxFontSizeMultiplier={1.15} style={CARD_MICRO}>CVV</Text>
              <Text maxFontSizeMultiplier={1.15} style={{ ...TYPE.cardValue, ...CARD_INK }}>
                {cvvText}
              </Text>
            </CardField>
          </View>
        </View>
        {/* Rim drawn above the art: a light hairline edge on every card, whatever its skin */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.14)",
          }}
        />
      </View>
    </Pressable>
  );
};

const Home = ({ navigation, route }) => {
  const [cards, setCards] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [toastText, setToastText] = useState(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);
  const { username, userPin } = route.params || {};
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(screenWidth - 40, 380);
  const cardHeight = Math.round(cardWidth / 1.586); // ID-1 bank card aspect ratio

  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [cardToDelete, setCardToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [revealedCards, setRevealedCards] = useState({});
  const hideTimers = useRef({});
  const getCardKey = (card) => card.id || card.cardNumber || card.name;
  const isCardRevealed = (card) => !!revealedCards[getCardKey(card)];
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [pinPromptVisible, setPinPromptVisible] = useState(false);
  const [pinInput, setPinInput] = useState("");
  // { card, action } waiting on the PIN prompt; action runs after a successful unlock
  const [pendingUnlock, setPendingUnlock] = useState(null);

  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => sub.remove();
  }, []);

  // Load whether biometric is enabled for this user
  useEffect(() => {
    let isMounted = true;
    const loadBiometricFlag = async () => {
      try {
        if (username) {
          const enabled = await SecureStorage.isBiometricEnabled(username);
          if (isMounted) setBiometricEnabled(!!enabled);
        }
      } catch (e) {
        if (isMounted) setBiometricEnabled(false);
      }
    };
    loadBiometricFlag();
    return () => {
      isMounted = false;
    };
  }, [username]);

  const hideAll = () => {
    Object.values(hideTimers.current).forEach(clearTimeout);
    hideTimers.current = {};
    setRevealedCards({});
  };

  const markRevealed = (card) => {
    const key = getCardKey(card);
    clearTimeout(hideTimers.current[key]);
    hideTimers.current[key] = setTimeout(() => {
      delete hideTimers.current[key];
      setRevealedCards((prev) => ({ ...prev, [key]: false }));
    }, AUTO_HIDE_MS);
    setRevealedCards((prev) => ({ ...prev, [key]: true }));
  };

  // Card details stay masked until the user proves it's them: biometrics if enabled, PIN otherwise
  const runUnlocked = async (card, action) => {
    if (isCardRevealed(card)) {
      action?.();
      return;
    }
    try {
      if (biometricEnabled) {
        await SecureStorage.authenticateWithBiometrics(username);
        markRevealed(card);
        action?.();
      } else {
        setPendingUnlock({ card, action });
        setPinInput("");
        setPinPromptVisible(true);
      }
    } catch (error) {
      // Cancelled or not recognised: the card just stays masked, so a toast is enough
      if (error?.message?.includes("Biometric authentication failed")) {
        showToast("Not verified. Card stays hidden");
        return;
      }
      Alert.alert(
        "Biometric authentication",
        error?.message || "Unable to verify biometrics."
      );
    }
  };

  const handleConfirmPinReveal = async () => {
    try {
      const isValid = await SecureStorage.validateUserPin(username, pinInput);
      if (isValid) {
        const { card, action } = pendingUnlock || {};
        if (card) markRevealed(card);
        setPinPromptVisible(false);
        setPinInput("");
        setPendingUnlock(null);
        action?.();
      } else {
        Alert.alert("Invalid PIN", "The PIN you entered is incorrect.");
      }
    } catch (e) {
      Alert.alert("Error", "Failed to verify PIN. Please try again.");
    }
  };

  const handleCancelPinReveal = () => {
    setPinPromptVisible(false);
    setPinInput("");
    setPendingUnlock(null);
  };

  // Load cards on mount and on focus; if AddCard passed allCards via params, use them directly
  useEffect(() => {
    if (!username || !userPin) return;
    if (route.params?.allCards) {
      setCards(route.params.allCards.map(normalizeCard));
      navigation.setParams({ allCards: undefined, newCard: undefined });
    } else {
      loadCards();
    }
  }, [username, userPin, route.params?.allCards]);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      if (username && userPin && !route.params?.allCards) {
        loadCards();
      }
    });
    return unsubscribe;
  }, [navigation, username, userPin]);

  // Leaving the screen re-masks everything
  useEffect(() => {
    const unsubscribe = navigation.addListener("blur", hideAll);
    return unsubscribe;
  }, [navigation]);

  useEffect(
    () => () => {
      clearTimeout(toastTimer.current);
      Object.values(hideTimers.current).forEach(clearTimeout);
    },
    []
  );

  const loadCards = async () => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
      return;
    }

    setIsLoading(true);
    try {
      // Optimized loading: try PIN-protected cards first, then fallback only if needed
      let loadedCards = await SecureStorage.loadCardsWithPin(username, userPin);

      // If no PIN-protected cards found, try one-time migration from legacy storage
      if (loadedCards.length === 0) {
        // Try legacy encrypted cards first
        try {
          loadedCards = await SecureStorage.loadCards(username);
          if (loadedCards.length > 0) {
            await SecureStorage.saveCardsWithPin(
              username,
              userPin,
              loadedCards
            );
            await SecureStorage.clearCards(username); // Clean up legacy storage
          }
        } catch (legacyError) {
          // Last resort: try plain text migration
          loadedCards = await SecureStorage.migrateExistingCards(username);
          if (loadedCards.length > 0) {
            await SecureStorage.saveCardsWithPin(
              username,
              userPin,
              loadedCards
            );
          }
        }
      }

      setCards(loadedCards.map(normalizeCard));
    } catch (error) {
      console.error("Error loading cards:", error);
      if (error.message.includes("invalid PIN")) {
        Alert.alert("Error", "Invalid PIN. Please login again.");
        navigation.reset({
          index: 0,
          routes: [{ name: "Login" }],
        });
      } else {
        Alert.alert("Error", "Failed to load cards. Please try again.");
      }
    }
    setIsLoading(false);
  };

  // Memoized filtered cards for better performance
  const filteredCards = React.useMemo(() => {
    if (!searchQuery.trim()) return cards;

    const query = searchQuery.toLowerCase().trim();
    return cards.filter((card) => {
      const cardName = card.name?.toLowerCase() || "";
      const cardNumber = card.cardNumber?.replace(/\s/g, "") || "";
      return cardName.includes(query) || cardNumber.includes(query);
    });
  }, [cards, searchQuery]);

  const openAddCard = () =>
    navigation.navigate("AddCard", {
      username: username,
      userPin: userPin,
    });

  const handleEditCard = (card) => {
    navigation.navigate("AddCard", {
      username: username,
      userPin: userPin,
      editCard: card,
    });
  };

  const handleDeleteCard = (card) => {
    setCardToDelete(card);
    setConfirmDeleteVisible(true);
  };

  const closeDeleteWarning = () => {
    setConfirmDeleteVisible(false);
    setCardToDelete(null);
  };

  const confirmDeleteCard = async () => {
    if (!cardToDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      const updatedCards = cards.filter((c) => c.id !== cardToDelete.id);
      await SecureStorage.saveCardsWithPin(username, userPin, updatedCards);
      if (!reduceMotion) {
        LayoutAnimation.configureNext(LayoutAnimation.create(240, "easeInEaseOut", "opacity"));
      }
      setCards(updatedCards);
      closeDeleteWarning();
      showToast("Card deleted");
    } catch (error) {
      // Leave the warning open so the user can retry or back out
      Alert.alert("Couldn't delete card", "Nothing was removed. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const showToast = (text) => {
    clearTimeout(toastTimer.current);
    setToastText(text);
    Animated.timing(toastAnim, {
      toValue: 1,
      duration: reduceMotion ? 0 : 200,
      useNativeDriver: true,
    }).start();
    toastTimer.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: reduceMotion ? 0 : 250,
        useNativeDriver: true,
      }).start(() => setToastText(null));
    }, 1400);
  };

  const copyValue = async (value, label) => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    showToast(`${label} copied`);
  };

  // Check authentication before rendering
  if (!userPin) {
    return (
      <SafeAreaView className="flex-1">
        <StatusBar barStyle="light-content" />
        <View className="flex-1 items-center justify-center px-8">
          <Text style={{ ...TYPE.body, color: MUTED, textAlign: "center" }}>
            Authentication required. Redirecting to login...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const isSearching = searchQuery.trim().length > 0;

  const renderList = () => (
    <View style={{ gap: 16 }}>
      {filteredCards.map((item, index) => (
        <SwipeableCard
          key={item.id || index.toString()}
          width={cardWidth}
          height={cardHeight}
          onSwipeLeft={() => handleDeleteCard(item)}
          onSwipeRight={() => runUnlocked(item, () => handleEditCard(item))}
        >
          <WalletCard
            item={item}
            index={index}
            width={cardWidth}
            height={cardHeight}
            revealed={isCardRevealed(item)}
            onPress={isCardRevealed(item) ? undefined : () => runUnlocked(item)}
            onCopy={copyValue}
            onLongPress={() => runUnlocked(item, () => handleEditCard(item))}
          />
        </SwipeableCard>
      ))}
    </View>
  );

  const renderEmpty = () =>
    isSearching ? (
      <View className="items-center pt-16 px-6">
        <MaterialCommunityIcons name="card-search-outline" size={32} color={MUTED} />
        <Text className="mt-4 text-center" maxFontSizeMultiplier={1.4} style={{ ...TYPE.heading, color: "#ffffff" }}>
          No cards match "{searchQuery.trim()}"
        </Text>
        <Text className="mt-1.5 text-center" maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED }}>
          Try the name on the card or its last 4 digits.
        </Text>
      </View>
    ) : (
      <View
        className="items-center justify-center px-8"
        style={{
          width: cardWidth,
          minHeight: cardHeight,
          borderRadius: 18,
          borderWidth: 1.5,
          borderStyle: "dashed",
          borderColor: "rgba(255,255,255,0.18)",
          paddingVertical: 24,
        }}
      >
        <MaterialCommunityIcons name="credit-card-plus-outline" size={30} color={MUTED} />
        <Text className="mt-3 text-center" maxFontSizeMultiplier={1.4} style={{ ...TYPE.heading, color: "#ffffff" }}>
          No cards yet
        </Text>
        <Text className="mt-1 text-center" maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED }}>
          Cards you add are encrypted and never leave this phone.
        </Text>
        <Pressable
          onPress={openAddCard}
          accessibilityRole="button"
          android_ripple={{ color: "rgba(4,33,14,0.18)" }}
          style={{
            marginTop: 20,
            height: 48,
            paddingHorizontal: 24,
            borderRadius: 24,
            overflow: "hidden",
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            backgroundColor: ACCENT,
          }}
        >
          <MaterialCommunityIcons name="plus" size={20} color={CTA_INK} />
          <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.button, fontSize: 15, color: CTA_INK }}>
            Add your first card
          </Text>
        </Pressable>
      </View>
    );

  return (
    <SafeAreaView className="flex-1">
      <StatusBar barStyle="light-content" />
      <View className="flex-1">
        <Welcome
          username={username}
          navigation={navigation}
          userPin={userPin}
          onAddCard={openAddCard}
        />

        {/* Search */}
        <View className="px-5 mt-6">
          <View
            className="flex-row items-center rounded-[14px] px-4 gap-3"
            style={{
              minHeight: 48,
              backgroundColor: SURFACE,
              borderWidth: 1,
              borderColor: searchFocused ? ACCENT : HAIRLINE,
            }}
          >
            <MaterialCommunityIcons name="magnify" size={20} color={MUTED} />
            <TextInput
              placeholder="Search name or last 4 digits"
              placeholderTextColor={PLACEHOLDER}
              accessibilityLabel="Search cards"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              cursorColor={ACCENT}
              selectionColor="rgba(0,200,81,0.35)"
              maxFontSizeMultiplier={1.4}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              style={{
                ...TYPE.input,
                flex: 1,
                color: "#ffffff",
                paddingVertical: 12,
                includeFontPadding: false,
              }}
            />
            {isSearching && (
              <Pressable
                onPress={() => setSearchQuery("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={10}
              >
                <MaterialCommunityIcons name="close-circle" size={18} color={MUTED} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Section header */}
        {!isLoading && cards.length > 0 && (
          <View className="px-5 mt-8 mb-5">
            <View className="flex-row items-center gap-2.5">
              <Text maxFontSizeMultiplier={1.4} accessibilityRole="header" style={{ ...TYPE.heading, color: "#ffffff" }}>
                Your cards
              </Text>
              <View
                className="rounded-full items-center justify-center px-2.5"
                style={{ minWidth: 26, height: 24, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
                accessibilityLabel={
                  isSearching
                    ? `${filteredCards.length} of ${cards.length} cards shown`
                    : `${cards.length} ${cards.length === 1 ? "card" : "cards"}`
                }
              >
                <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.action, color: MUTED }}>
                  {isSearching ? `${filteredCards.length} of ${cards.length}` : cards.length}
                </Text>
              </View>
            </View>

            {/* Gesture legend: each gesture is its own item, so it scans instead of reading as a sentence */}
            <View className="flex-row flex-wrap items-center mt-3" style={{ columnGap: 18, rowGap: 6 }}>
              {GESTURES.map((g) => (
                <View key={g.label} className="flex-row items-center gap-1.5">
                  <MaterialCommunityIcons name={g.icon} size={16} color={PLACEHOLDER} />
                  <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.caption, color: PLACEHOLDER }}>
                    {g.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {isLoading ? (
          <View className="flex-1 items-center justify-center gap-3">
            <ActivityIndicator color={MUTED} />
            <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED }}>
              Unlocking your cards
            </Text>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: cards.length > 0 ? 4 : 28,
              paddingBottom: 40,
              alignItems: "center",
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {filteredCards.length > 0 ? renderList() : renderEmpty()}

            {cards.length > 0 && (
              <View className="flex-row items-center justify-center gap-1.5 mt-8">
                <MaterialCommunityIcons name="lock-outline" size={14} color={PLACEHOLDER} />
                <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.caption, color: PLACEHOLDER }}>
                  Encrypted and stored only on this device
                </Text>
              </View>
            )}
          </ScrollView>
        )}
      </View>

      {/* Copy confirmation */}
      {toastText && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          className="absolute self-center flex-row items-center gap-2 rounded-full px-4"
          style={{
            bottom: 32,
            height: 44,
            backgroundColor: SHEET,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.12)",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.4,
            shadowRadius: 16,
            elevation: 12,
            opacity: toastAnim,
            transform: [
              { translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
            ],
          }}
        >
          <MaterialCommunityIcons name="check-circle" size={18} color={ACCENT} />
          <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, fontSize: 14, color: "#ffffff" }}>
            {toastText}
          </Text>
        </Animated.View>
      )}

      <InvalidModal
        visible={confirmDeleteVisible}
        title="Delete this card?"
        description="It will be permanently removed from this device. This can't be undone."
        cancelText="Cancel"
        confirmText="Delete card"
        destructive
        busy={isDeleting}
        onCancel={closeDeleteWarning}
        onConfirm={confirmDeleteCard}
      >
        {cardToDelete && <CardSummary card={cardToDelete} />}
      </InvalidModal>

      {/* PIN prompt, used to unlock card details when biometrics are off */}
      <Modal
        transparent
        visible={pinPromptVisible}
        animationType="fade"
        onRequestClose={handleCancelPinReveal}
      >
        <View
          className="flex-1 items-center justify-center px-6"
          style={{ backgroundColor: "rgba(5,5,20,0.75)" }}
        >
          <View
            className="w-full rounded-3xl p-6"
            style={{
              maxWidth: 360,
              backgroundColor: SHEET,
              borderWidth: 1,
              borderColor: HAIRLINE,
            }}
          >
            <View
              className="items-center justify-center rounded-full self-center mb-4"
              style={{ width: 48, height: 48, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
            >
              <MaterialCommunityIcons name="lock-outline" size={22} color="#ffffff" />
            </View>
            <Text className="text-center" maxFontSizeMultiplier={1.4} style={{ ...TYPE.modalTitle, color: "#ffffff" }}>
              Enter your PIN
            </Text>
            <Text className="text-center mt-1.5 mb-5" maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED }}>
              Confirm it's you to see this card's details.
            </Text>
            <TextInput
              value={pinInput}
              onChangeText={(text) => setPinInput(text.replace(/\D/g, ""))}
              placeholder="••••"
              placeholderTextColor={PLACEHOLDER}
              accessibilityLabel="PIN"
              secureTextEntry
              autoFocus
              keyboardType="number-pad"
              maxLength={6}
              cursorColor={ACCENT}
              onSubmitEditing={() => pinInput.length >= 4 && handleConfirmPinReveal()}
              className="rounded-[14px] px-4 mb-5"
              style={{
                ...TYPE.dataInput,
                letterSpacing: 8,
                textAlign: "center",
                color: "#ffffff",
                minHeight: 52,
                backgroundColor: SURFACE,
                borderWidth: 1,
                borderColor: HAIRLINE,
              }}
            />
            <View className="flex-row gap-3">
              <Pressable
                onPress={handleCancelPinReveal}
                accessibilityRole="button"
                className="flex-1 rounded-full items-center justify-center"
                style={{ height: 48, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
              >
                <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, color: "#ffffff" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmPinReveal}
                disabled={pinInput.length < 4}
                accessibilityRole="button"
                accessibilityState={{ disabled: pinInput.length < 4 }}
                className="flex-1 rounded-full items-center justify-center"
                style={{
                  height: 48,
                  backgroundColor: pinInput.length < 4 ? "rgba(255,255,255,0.06)" : ACCENT,
                }}
              >
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{ ...TYPE.secondary, color: pinInput.length < 4 ? PLACEHOLDER : CTA_INK }}
                >
                  Unlock
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Home;
