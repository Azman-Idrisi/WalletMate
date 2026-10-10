import {
  StatusBar,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Pressable,
  Modal,
  ScrollView,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Animated,
  AccessibilityInfo,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import React, { useState, useEffect, useRef } from "react";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import InvalidModal from "./InvalidModal";
import SecureStorage from "../utils/SecureStorage";
import { COLORS, FLAGS, CARD_SKINS } from "../constants";
import detectCardBrand from "../utils/detectCardBrand";
import { TYPE as T, CARD_INK as cardInk, CARD_MICRO as cardMicroStyle } from "../constants/typography";

// Screen palette: derived from the app background (#101026), accent is the app's green.
const ACCENT = "#00c851";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const SHEET = "#17172f";
const ERROR = "#ff6b6b";
const WARNING = "#f5b74e";

// Luhn checksum: catches most single-digit typos and swapped digits
const passesLuhn = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
};

// Only judges a finished MM/YY; partial input is never flagged mid-typing
const checkExpiry = (value) => {
  if (value.length < 5) return null;
  const month = Number(value.slice(0, 2));
  const year = 2000 + Number(value.slice(3, 5));
  if (month < 1 || month > 12) return { level: "error", text: "Month must be 01 to 12" };
  const now = new Date();
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
    return { level: "warning", text: "This card has expired" };
  }
  return null;
};

// Typed characters render bright, the unfilled template stays dim, so the card fills in as you type
const PreviewText = ({ typed, template, style, className }) => (
  <Text
    className={className}
    style={style}
    numberOfLines={1}
    adjustsFontSizeToFit
    maxFontSizeMultiplier={1.15}
  >
    <Text>{typed}</Text>
    <Text style={{ color: "rgba(255,255,255,0.38)" }}>{template.slice(typed.length)}</Text>
  </Text>
);

// Primary pill: lit-from-above green fill, top-edge highlight, tinted ring and glow,
// icon badge, and a spring press. Static styles only (NativeWind drops function styles).
const PrimaryButton = ({ label, icon, onPress, enabled, loading, reduceMotion, hint }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const pressTo = (toValue) => {
    if (reduceMotion) return;
    Animated.spring(scale, { toValue, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  };
  const ink = enabled ? "#04210e" : PLACEHOLDER;

  return (
    <Animated.View
      style={{
        transform: [{ scale }],
        borderRadius: 29,
        shadowColor: ACCENT,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: enabled ? 0.4 : 0,
        shadowRadius: 18,
        elevation: enabled ? 10 : 0,
      }}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => pressTo(0.97)}
        onPressOut={() => pressTo(1)}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: !enabled || loading, busy: loading }}
        style={{
          height: 58,
          borderRadius: 29,
          overflow: "hidden",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: enabled ? ACCENT : "rgba(255,255,255,0.06)",
          borderWidth: 1,
          borderColor: enabled ? "rgba(255,255,255,0.28)" : HAIRLINE,
        }}
      >
        {enabled && (
          <Svg width="100%" height="100%" style={{ position: "absolute" }}>
            <Defs>
              <LinearGradient id="ctaFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#3ff294" />
                <Stop offset="1" stopColor="#00b347" />
              </LinearGradient>
              <LinearGradient id="ctaShine" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#ffffff" stopOpacity="0.35" />
                <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#ctaFill)" />
            <Rect width="100%" height="45%" fill="url(#ctaShine)" />
          </Svg>
        )}

        <View
          className="absolute items-center justify-center rounded-full"
          style={{
            left: 10,
            width: 38,
            height: 38,
            backgroundColor: enabled ? "rgba(4,33,14,0.14)" : "rgba(255,255,255,0.06)",
          }}
        >
          {loading ? (
            <ActivityIndicator size="small" color={ink} />
          ) : (
            <MaterialCommunityIcons name={icon} size={20} color={ink} />
          )}
        </View>

        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...T.button, color: ink, includeFontPadding: false }}
        >
          {loading ? "Saving..." : label}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

// Label above an input surface; focus recolors the border without shifting layout.
const Field = ({ label, focused, message, children, style }) => {
  const tone = message ? (message.level === "error" ? ERROR : WARNING) : null;
  return (
    <View style={style}>
      <Text className="mb-1.5" maxFontSizeMultiplier={1.6} style={{ ...T.label, color: MUTED }}>
        {label}
      </Text>
      <View
        className="flex-row items-center rounded-[14px] px-4 gap-2"
        style={{
          minHeight: 52,
          backgroundColor: SURFACE,
          borderWidth: 1,
          borderColor: tone || (focused ? ACCENT : HAIRLINE),
        }}
      >
        {children}
      </View>
      {message && (
        <View className="flex-row items-center gap-1.5 mt-1.5" accessibilityLiveRegion="polite">
          <MaterialCommunityIcons
            name={message.level === "error" ? "alert-circle-outline" : "alert-outline"}
            size={14}
            color={tone}
          />
          <Text maxFontSizeMultiplier={1.6} style={{ ...T.helper, color: tone, flexShrink: 1 }}>
            {message.text}
          </Text>
        </View>
      )}
    </View>
  );
};

const AddCard = ({ route, navigation }) => {
  const [focusedField, setFocusedField] = useState(null);
  const [cardNumber, setCardNumber] = useState("");
  const [name, setName] = useState("");
  const [validThru, setValidThru] = useState("");
  const [cvv, setCvv] = useState("");
  const [flag, setFlag] = useState("");
  const [selectedColor, setSelectedColor] = useState(COLORS[5]);
  const [selectedSkin, setSelectedSkin] = useState(CARD_SKINS[0]);
  const [colorModalVisible, setColorModalVisible] = useState(false);
  const [flagModalVisible, setFlagModalVisible] = useState(false);
  const [invalidModalVisible, setInvalidModalVisible] = useState(false);
  const [existingCards, setExistingCards] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const { username, userPin, editCard } = route.params;
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(screenWidth - 40, 380);
  const cardHeight = Math.round(cardWidth / 1.586); // ID-1 bank card aspect ratio
  const digits = cardNumber.replace(/\D/g, "");
  const isComplete = digits.length === 16;
  const numberLooksValid = isComplete && passesLuhn(digits);
  const numberMessage =
    isComplete && !numberLooksValid
      ? { level: "warning", text: "This number looks mistyped. Check the digits." }
      : null;
  const expiryMessage = checkExpiry(validThru);
  const canSubmit = isComplete && expiryMessage?.level !== "error";
  const remaining = 16 - digits.length;
  const submitHint = digits.length === 0
    ? "Enter your 16-digit card number to continue"
    : !isComplete
    ? `${remaining} more digit${remaining === 1 ? "" : "s"} to go`
    : expiryMessage?.level === "error"
      ? "Fix the expiry date to continue"
      : null;

  const nameRef = useRef(null);
  const expiryRef = useRef(null);
  const cvvRef = useRef(null);

  // Card turns over while the CVV field is focused, like reading the back of a real card
  const flip = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
  }, []);
  useEffect(() => {
    const toValue = focusedField === "cvv" ? 1 : 0;
    if (reduceMotion) {
      flip.setValue(toValue);
    } else {
      Animated.spring(flip, {
        toValue,
        friction: 9,
        tension: 50,
        useNativeDriver: true,
      }).start();
    }
  }, [focusedField, reduceMotion]);


  // minHeight (not height) so large accessibility text grows the field instead of clipping
  const inputStyle = {
    flex: 1,
    minHeight: 50,
    color: "white",
    ...T.input,
    textAlignVertical: "center",
    includeFontPadding: false,
    paddingTop: 0,
    paddingBottom: 0,
  };
  const dataInputStyle = { ...inputStyle, ...T.dataInput };

  // Load existing cards from secure storage
  useEffect(() => {
    if (username && userPin) {
      loadExistingCards();
    }
  }, [username, userPin]);

  // Populate form when editing a card
  useEffect(() => {
    if (editCard) {
      setCardNumber(editCard.cardNumber);
      setName(editCard.name);
      setValidThru(editCard.validThru);
      setCvv(editCard.cvv);
      setFlag(editCard.flag);
      setSelectedColor(editCard.color);
      if (editCard.skin) {
        const found = CARD_SKINS.find((s) => s.id === editCard.skin.id);
        if (found) setSelectedSkin(found);
      }
    }
  }, [editCard]);

  const loadExistingCards = async () => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
      return;
    }

    try {
      // Optimized loading: try PIN-protected cards first, then fallback only if needed
      let cards = await SecureStorage.loadCardsWithPin(username, userPin);

      // If no PIN-protected cards found, try one-time migration from legacy storage
      if (cards.length === 0) {
        // Try legacy encrypted cards first
        try {
          cards = await SecureStorage.loadCards(username);
          if (cards.length > 0) {
            await SecureStorage.saveCardsWithPin(username, userPin, cards);
            await SecureStorage.clearCards(username); // Clean up legacy storage
          }
        } catch (legacyError) {
          // Last resort: try plain text migration
          cards = await SecureStorage.migrateExistingCards(username);
          if (cards.length > 0) {
            await SecureStorage.saveCardsWithPin(username, userPin, cards);
          }
        }
      }

      setExistingCards(cards);
    } catch (error) {
      if (error.message.includes("invalid PIN")) {
        Alert.alert("Error", "Invalid PIN. Please login again.");
        navigation.reset({
          index: 0,
          routes: [{ name: "Login" }],
        });
      }
    }
  };

  const handleAddCard = async () => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
      return;
    }

    if (isLoading) return; // Prevent multiple submissions

    // Remove spaces and check if we have 16 digits
    const cleanCardNumber = cardNumber.replace(/\s/g, "");
    if (cleanCardNumber.length < 16) {
      setInvalidModalVisible(true);
      return;
    }

    if (expiryMessage?.level === "error") {
      expiryRef.current?.focus();
      return;
    }

    setIsLoading(true);

    // Create card object with all the details
    const cardData = {
      cardNumber,
      name,
      validThru,
      cvv,
      flag,
      color: selectedColor,
      skin: selectedSkin,
      id: editCard ? editCard.id : Date.now().toString(), // Keep existing ID when editing
    };

    let allCards;
    if (editCard) {
      // More efficient update: find index and replace directly
      allCards = [...existingCards];
      const cardIndex = allCards.findIndex((card) => card.id === editCard.id);
      if (cardIndex !== -1) {
        allCards[cardIndex] = cardData;
      }
    } else {
      // Add new card efficiently
      allCards = [...existingCards, cardData];
    }

    // Save to PIN-protected storage
    try {
      await SecureStorage.saveCardsWithPin(username, userPin, allCards);

      navigation.navigate("Home", {
        username: username,
        userPin: userPin,
        allCards: allCards,
      });
    } catch (error) {
      Alert.alert("Error", "Failed to save card. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleValidThruChange = (text) => {
    // Remove any non-digit characters
    const cleanedText = text.replace(/\D/g, "");

    // Format as MM/YY
    if (cleanedText.length <= 2) {
      setValidThru(cleanedText);
    } else {
      setValidThru(
        cleanedText.substring(0, 2) + "/" + cleanedText.substring(2, 4)
      );
    }

    // Finished expiry moves straight on to CVV
    if (cleanedText.length === 4 && validThru.replace(/\D/g, "").length < 4) {
      cvvRef.current?.focus();
    }
  };

  const handleCardNumberChange = (input) => {
    const raw = input.replace(/\D/g, "");
    const trimmed = raw.slice(0, 16);
    const formatted = trimmed.replace(/(.{4})/g, "$1 ").trim();

    setCardNumber(formatted);

    // Finished number moves on to the name; only on the keystroke that completes it
    if (trimmed.length === 16 && digits.length < 16) {
      nameRef.current?.focus();
    }

    const detectedBrand = detectCardBrand(trimmed);
    if (detectedBrand) {
      const matched = FLAGS.find((f) => f.name === detectedBrand);
      if (matched) setFlag(matched);
    } else {
      setFlag("");
    }
  };

  const openFlagModal = () => {
    setFlagModalVisible(true);
  };

  const selectColor = (color) => {
    setSelectedColor(color);
    setSelectedSkin(CARD_SKINS[0]); // reset to default (color-only) skin
    setColorModalVisible(false);
  };

  const selectFlag = (flag) => {
    setFlag(flag);
    setFlagModalVisible(false);
  };


  const isSkin = selectedSkin && selectedSkin.image;

  // Front fades out at the halfway point so Android never shows a mirrored face
  const frontStyle = {
    opacity: flip.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] }),
    transform: [
      { perspective: 1000 },
      { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) },
    ],
  };
  const backStyle = {
    opacity: flip.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [0, 0, 1, 1] }),
    transform: [
      { perspective: 1000 },
      { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "360deg"] }) },
    ],
  };
  const faceStyle = {
    position: "absolute",
    width: cardWidth,
    height: cardHeight,
    borderRadius: 18,
    overflow: "hidden",
    backfaceVisibility: "hidden",
    // Hairline edge keeps dark skins from dissolving into the navy background
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: isSkin ? "#1c1c34" : selectedColor.color,
    shadowColor: isSkin ? "#000" : selectedColor.color,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 22,
    elevation: 14,
  };

  const renderCardSurface = () => (
    <>
      {isSkin && (
        <Image
          source={selectedSkin.image}
          className="absolute inset-0"
          style={{ width: cardWidth, height: cardHeight }}
          resizeMode="cover"
        />
      )}
      {/* Light falloff across the face gives the flat fill some material */}
      <Svg width={cardWidth} height={cardHeight} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.22" />
          </LinearGradient>
        </Defs>
        <Rect width={cardWidth} height={cardHeight} fill="url(#sheen)" />
      </Svg>
    </>
  );

  const swatchTiles = [{ id: "color" }, ...CARD_SKINS.filter((s) => s.image)];

  return (
    <SafeAreaView className="flex-1">
      <StatusBar barStyle="light-content" />
      <View className="flex-1">
        {/* Top bar: back + centered title, balanced by a same-width spacer */}
        <View className="flex-row items-center justify-between px-5 pt-2 pb-3">
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            className="items-center justify-center rounded-full"
            style={{
              width: 44,
              height: 44,
              backgroundColor: SURFACE,
              borderWidth: 1,
              borderColor: HAIRLINE,
            }}
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color="#ffffff" />
          </Pressable>
          <Text
            maxFontSizeMultiplier={1.4}
            style={{ ...T.title, color: "#ffffff" }}
            accessibilityRole="header"
          >
            {editCard ? "Edit Card" : "Add New Card"}
          </Text>
          <View style={{ width: 44 }} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Live card preview */}
            <View
              className="self-center mt-3"
              style={{ width: cardWidth, height: cardHeight }}
              accessible
              accessibilityLabel="Card preview"
            >
              <Animated.View style={[faceStyle, frontStyle]}>
                {renderCardSurface()}
                <View className="flex-1 justify-between" style={{ padding: 20 }}>
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <MaterialCommunityIcons
                        name="integrated-circuit-chip"
                        size={34}
                        color="#e9d8a6"
                      />
                      <MaterialCommunityIcons
                        name="contactless-payment"
                        size={22}
                        color="rgba(255,255,255,0.85)"
                      />
                    </View>
                    {flag && flag.image && (
                      <Image
                        source={flag.image}
                        style={{ width: 52, height: 32, resizeMode: "contain" }}
                      />
                    )}
                  </View>

                  <PreviewText
                    typed={cardNumber}
                    template="0000 0000 0000 0000"
                    style={{
                      ...T.cardNumber,
                      ...cardInk,
                      fontSize: Math.round(cardWidth * 0.064),
                    }}
                  />

                  <View className="flex-row items-end justify-between">
                    <View className="flex-1 mr-4">
                      <Text maxFontSizeMultiplier={1.15} style={cardMicroStyle}>
                        CARDHOLDER
                      </Text>
                      <Text
                        maxFontSizeMultiplier={1.15}
                        style={{
                          ...T.cardValue,
                          ...cardInk,
                          color: name === "" ? "rgba(255,255,255,0.38)" : "#ffffff",
                        }}
                        numberOfLines={1}
                      >
                        {name === "" ? "YOUR NAME" : name.toUpperCase()}
                      </Text>
                    </View>
                    <View>
                      <Text maxFontSizeMultiplier={1.15} style={cardMicroStyle}>
                        VALID THRU
                      </Text>
                      <PreviewText
                        typed={validThru}
                        template="MM/YY"
                        style={{ ...T.cardValue, ...cardInk }}
                      />
                    </View>
                  </View>
                </View>
              </Animated.View>

              <Animated.View style={[faceStyle, backStyle]}>
                {renderCardSurface()}
                <View style={{ height: 42, marginTop: 22, backgroundColor: "#0b0b14" }} />
                <View className="flex-row items-center px-5 mt-5 gap-3">
                  <View
                    className="flex-1 rounded-[4px]"
                    style={{ height: 36, backgroundColor: "rgba(255,255,255,0.85)" }}
                  />
                  <View
                    className="rounded-[6px] items-center justify-center px-3"
                    style={{ height: 36, minWidth: 64, backgroundColor: "#ffffff" }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.15}
                      style={{ ...T.cardValue, fontSize: 16, color: "#101026" }}
                    >
                      {cvv === "" ? "•••" : cvv}
                    </Text>
                  </View>
                </View>
                <Text
                  className="text-right px-5 mt-1.5"
                  maxFontSizeMultiplier={1.15}
                  style={cardMicroStyle}
                >
                  SECURITY CODE
                </Text>
              </Animated.View>
            </View>

            {/* Card details */}
            <View className="mt-8 gap-4">
              <Field
                label="Card number"
                focused={focusedField === "cardNumber"}
                message={numberMessage}
              >
                <TextInput
                  returnKeyType="next"
                  onSubmitEditing={() => nameRef.current?.focus()}
                  placeholder="1234 5678 9012 3456"
                  placeholderTextColor={PLACEHOLDER}
                  accessibilityLabel="Card number"
                  value={cardNumber}
                  onChangeText={handleCardNumberChange}
                  autoCapitalize="none"
                  // TEMP(screenshots): restore autoComplete="cc-number" — Android hides cc-autofill fields from capture
                  autoComplete="off"
                  keyboardType="numeric"
                  maxLength={19}
                  onFocus={() => setFocusedField("cardNumber")}
                  onBlur={() => setFocusedField(null)}
                  style={[dataInputStyle, { letterSpacing: (T.dataInput.letterSpacing || 0) + 0.5 }]}
                />
                {flag && flag.image && (
                  <Image
                    source={flag.image}
                    style={{ width: 36, height: 22, resizeMode: "contain" }}
                  />
                )}
                {numberLooksValid && (
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={20}
                    color={ACCENT}
                    accessibilityLabel="Card number looks valid"
                  />
                )}
              </Field>

              <Field label="Name on card" focused={focusedField === "name"}>
                <TextInput
                  ref={nameRef}
                  returnKeyType="next"
                  onSubmitEditing={() => expiryRef.current?.focus()}
                  placeholder="As printed on the card"
                  placeholderTextColor={PLACEHOLDER}
                  accessibilityLabel="Name on card"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  autoComplete="name"
                  maxLength={20}
                  onFocus={() => setFocusedField("name")}
                  onBlur={() => setFocusedField(null)}
                  style={inputStyle}
                />
              </Field>

              <View className="flex-row items-start gap-3">
                <Field
                  label="Expiry"
                  focused={focusedField === "validThru"}
                  message={expiryMessage}
                  style={{ flex: 1 }}
                >
                  <TextInput
                    ref={expiryRef}
                    returnKeyType="next"
                    onSubmitEditing={() => cvvRef.current?.focus()}
                    placeholder="MM/YY"
                    placeholderTextColor={PLACEHOLDER}
                    accessibilityLabel="Expiry date, month and year"
                    value={validThru}
                    onChangeText={handleValidThruChange}
                    // TEMP(screenshots): restore autoComplete="cc-exp" — Android hides cc-autofill fields from capture
                    autoComplete="off"
                    keyboardType="numeric"
                    maxLength={5}
                    onFocus={() => setFocusedField("validThru")}
                    onBlur={() => setFocusedField(null)}
                    style={dataInputStyle}
                  />
                </Field>

                <Field label="CVV" focused={focusedField === "cvv"} style={{ flex: 1 }}>
                  <TextInput
                    ref={cvvRef}
                    returnKeyType="done"
                    placeholder="•••"
                    placeholderTextColor={PLACEHOLDER}
                    accessibilityLabel="CVV"
                    value={cvv}
                    onChangeText={(text) => setCvv(text.replace(/\D/g, ""))}
                    // TEMP(screenshots): restore autoComplete="cc-csc" — Android hides cc-autofill fields from capture
                    autoComplete="off"
                    keyboardType="numeric"
                    maxLength={4}
                    onFocus={() => setFocusedField("cvv")}
                    onBlur={() => setFocusedField(null)}
                    style={dataInputStyle}
                  />
                  <MaterialCommunityIcons name="credit-card-chip-outline" size={20} color={PLACEHOLDER} />
                </Field>
              </View>

              {/* Card design: color plus image skins, picked inline */}
              <View>
                <Text className="mb-2" maxFontSizeMultiplier={1.6} style={{ ...T.label, color: MUTED }}>
                  Card design
                </Text>
                <FlatList
                  data={swatchTiles}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={{ gap: 10 }}
                  renderItem={({ item }) => {
                    const isColorTile = item.id === "color";
                    const isSelected = isColorTile
                      ? !isSkin
                      : selectedSkin?.id === item.id;
                    return (
                      <Pressable
                        onPress={() =>
                          isColorTile ? setColorModalVisible(true) : setSelectedSkin(item)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={isColorTile ? "Solid color" : item.name}
                        accessibilityState={{ selected: isSelected }}
                        style={{
                          padding: 2,
                          borderRadius: 12,
                          borderWidth: 2,
                          borderColor: isSelected ? ACCENT : "transparent",
                        }}
                      >
                        {isColorTile ? (
                          <View
                            className="items-center justify-center rounded-[8px]"
                            style={{ width: 64, height: 40, backgroundColor: selectedColor.color }}
                          >
                            <MaterialCommunityIcons name="palette-outline" size={18} color="#ffffff" />
                          </View>
                        ) : (
                          <Image
                            source={item.image}
                            style={{ width: 64, height: 40, borderRadius: 8 }}
                            resizeMode="cover"
                          />
                        )}
                      </Pressable>
                    );
                  }}
                />
              </View>

              {/* Network: auto-detected from the number, can be overridden */}
              <View>
                <Text className="mb-1.5" maxFontSizeMultiplier={1.6} style={{ ...T.label, color: MUTED }}>
                  Card network
                </Text>
                <Pressable
                  onPress={openFlagModal}
                  accessibilityRole="button"
                  accessibilityLabel={flag ? `Card network: ${flag.name}` : "Choose card network"}
                  className="flex-row items-center rounded-[14px] px-4 gap-3"
                  style={{
                    minHeight: 52,
                    backgroundColor: SURFACE,
                    borderWidth: 1,
                    borderColor: HAIRLINE,
                  }}
                >
                  {flag && flag.image && (
                    <Image
                      source={flag.image}
                      style={{ width: 36, height: 22, resizeMode: "contain" }}
                    />
                  )}
                  <Text
                    className="flex-1"
                    maxFontSizeMultiplier={1.6}
                    style={{ ...T.input, color: flag ? "#ffffff" : MUTED }}
                    numberOfLines={1}
                  >
                    {flag ? flag.name : "Detected from card number"}
                  </Text>
                  <MaterialCommunityIcons name="chevron-down" size={22} color={MUTED} />
                </Pressable>
              </View>
            </View>
          </ScrollView>

          {/* Primary action stays in reach while the keyboard is open */}
          <View className="px-5 pt-2 pb-4" style={{ backgroundColor: "#101026" }}>
            {/* Soft fade instead of a hard rule: the form scrolls away under the footer */}
            <Svg
              width="100%"
              height={28}
              style={{ position: "absolute", top: -28, left: 0, right: 0 }}
              pointerEvents="none"
            >
              <Defs>
                <LinearGradient id="footerFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#101026" stopOpacity="0" />
                  <Stop offset="1" stopColor="#101026" stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#footerFade)" />
            </Svg>

            {submitHint && (
              <View className="flex-row items-center justify-center gap-1.5 mb-2.5">
                <MaterialCommunityIcons name="information-outline" size={14} color={MUTED} />
                <Text maxFontSizeMultiplier={1.4} style={{ ...T.helper, color: MUTED }}>
                  {submitHint}
                </Text>
              </View>
            )}

            <PrimaryButton
              label={editCard ? "Save Changes" : "Add Card"}
              icon={editCard ? "content-save-outline" : "credit-card-plus-outline"}
              onPress={handleAddCard}
              enabled={canSubmit}
              loading={isLoading}
              reduceMotion={reduceMotion}
              hint={submitHint || undefined}
            />
          </View>
        </KeyboardAvoidingView>
      </View>

      {/* Color Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={colorModalVisible}
        onRequestClose={() => setColorModalVisible(false)}
      >
        <View
          className="flex-1 justify-center items-center"
          style={{ backgroundColor: "rgba(5,5,20,0.75)" }}
        >
          <View
            className="rounded-[24px] p-6"
            style={{
              width: "84%",
              maxWidth: 360,
              backgroundColor: SHEET,
              borderWidth: 1,
              borderColor: HAIRLINE,
            }}
          >
            <Text className="mb-5" style={{ ...T.modalTitle, color: "#ffffff" }}>
              Card color
            </Text>

            <View className="flex-row flex-wrap gap-3 mb-6">
              {COLORS.map((colorObj, index) => {
                const isSelected = !isSkin && selectedColor.color === colorObj.color;
                return (
                  <Pressable
                    key={index}
                    onPress={() => selectColor(colorObj)}
                    accessibilityRole="button"
                    accessibilityLabel={colorObj.name}
                    accessibilityState={{ selected: isSelected }}
                    className="items-center justify-center"
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      backgroundColor: colorObj.color,
                      borderWidth: 2,
                      borderColor: isSelected ? "#ffffff" : "transparent",
                    }}
                  >
                    {isSelected && (
                      <MaterialCommunityIcons name="check" size={22} color="#ffffff" />
                    )}
                  </Pressable>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => setColorModalVisible(false)}
              className="rounded-full py-3"
              style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
            >
              <Text className="text-center" style={{ ...T.secondary, color: "#ffffff" }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Flag Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={flagModalVisible}
        onRequestClose={() => setFlagModalVisible(false)}
      >
        <View
          className="flex-1 justify-center items-center"
          style={{ backgroundColor: "rgba(5,5,20,0.75)" }}
        >
          <View
            className="rounded-[24px] p-6"
            style={{
              width: "84%",
              maxWidth: 360,
              maxHeight: 440,
              backgroundColor: SHEET,
              borderWidth: 1,
              borderColor: HAIRLINE,
            }}
          >
            <Text className="mb-5" style={{ ...T.modalTitle, color: "#ffffff" }}>
              Card network
            </Text>

            <ScrollView>
              <View className="flex-row flex-wrap justify-between">
                {FLAGS.map((flagItem, index) => {
                  const isSelected = flag && flag.name === flagItem.name;
                  return (
                    <Pressable
                      key={index}
                      onPress={() => selectFlag(flagItem)}
                      accessibilityRole="button"
                      accessibilityLabel={flagItem.name}
                      accessibilityState={{ selected: !!isSelected }}
                      className="items-center justify-center rounded-[14px] mb-3"
                      style={{
                        width: "31%",
                        height: 64,
                        backgroundColor: SURFACE,
                        borderWidth: 1,
                        borderColor: isSelected ? ACCENT : HAIRLINE,
                      }}
                    >
                      <Image
                        source={flagItem.image}
                        style={{ width: 48, height: 30, resizeMode: "contain" }}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setFlagModalVisible(false)}
              className="rounded-full py-3 mt-3"
              style={{ backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
            >
              <Text className="text-center" style={{ ...T.secondary, color: "#ffffff" }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* App Modal: Invalid Card */}
      <InvalidModal
        visible={invalidModalVisible}
        title="Please enter a valid card number"
        cancelText="Close"
        onClose={() => setInvalidModalVisible(false)}
      />
    </SafeAreaView>
  );
};

export default AddCard;
