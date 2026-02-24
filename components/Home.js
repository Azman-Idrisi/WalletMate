import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StatusBar,
  SafeAreaView,
  Image,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Animated,
  Clipboard,
  Modal,
} from "react-native";
import { PanGestureHandler, State } from "react-native-gesture-handler";
import SecureStorage from "../utils/SecureStorage";

import Welcome from "./Welcome";
import InvalidModal from "./InvalidModal";
import { SearchIcon, AddIcon, DeleteIcon, EyeIcon } from "../constants";

const SwipeableCard = ({ item, onDelete, children }) => {
  const translateX = React.useRef(new Animated.Value(0)).current;

  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX } }],
    {
      useNativeDriver: false,
      listener: (event) => {
        const { translationX } = event.nativeEvent;
        // Only allow left swipe (negative values) and limit the distance
        if (translationX > 0) {
          translateX.setValue(0);
        } else if (translationX < -80) {
          // Limit swipe distance to maximum of 80px
          translateX.setValue(-80);
        }
      },
    }
  );

  const onHandlerStateChange = (event) => {
    if (event.nativeEvent.state === State.END) {
      const { translationX } = event.nativeEvent;

      if (translationX < -40) {
        // Small swipe threshold - trigger delete with confirmation

        // First, snap back to original position
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: false,
          tension: 100,
          friction: 8,
        }).start();

        // Then trigger delete confirmation
        onDelete(item);
      } else {
        // Snap back to original position
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: false,
          tension: 100,
          friction: 8,
        }).start();
      }
    }
  };

  return (
    <View style={{ marginBottom: 16, width: 332 }}>
      {/* Delete Background - Red gradient that appears when swiping */}
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          height: 170,
          backgroundColor: "#e74c3c",
          borderRadius: 14,
          justifyContent: "center",
          alignItems: "flex-end",
          paddingRight: 20,
          zIndex: 1,
        }}
      >
        <DeleteIcon stroke="#ffffff" />
        <Text
          style={{
            color: "white",
            marginTop: 8,
            fontSize: 12,
            fontWeight: "bold",
          }}
        >
          DELETE
        </Text>
      </View>

      {/* Card */}
      <PanGestureHandler
        onGestureEvent={onGestureEvent}
        onHandlerStateChange={onHandlerStateChange}
        activeOffsetX={[-5, 0]} // Only allow left swipe with smaller threshold
        failOffsetY={[-5, 5]}
      >
        <Animated.View
          style={{
            transform: [{ translateX }],

            zIndex: 2,
            backgroundColor: "transparent",
          }}
        >
          {children}
        </Animated.View>
      </PanGestureHandler>
    </View>
  );
};

const Home = ({ navigation, route }) => {
  const [cards, setCards] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showCopiedMessage, setShowCopiedMessage] = useState(false);
  const copiedOpacity = useRef(new Animated.Value(0)).current;
  const { username, newCard, allCards, userPin } = route.params || {};

  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [cardToDelete, setCardToDelete] = useState(null);

  const [revealedCards, setRevealedCards] = useState({});
  const getCardKey = (card) => card.id || card.cardNumber || card.name;
  const isCardRevealed = (card) => !!revealedCards[getCardKey(card)];
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [pinPromptVisible, setPinPromptVisible] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pendingRevealCard, setPendingRevealCard] = useState(null);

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

  const toggleReveal = async (card) => {
    const key = getCardKey(card);
    if (revealedCards[key]) {
      setRevealedCards((prev) => ({ ...prev, [key]: false }));
      return;
    }
    try {
      if (biometricEnabled) {
        await SecureStorage.authenticateWithBiometrics(username);
        setRevealedCards((prev) => ({ ...prev, [key]: true }));
      } else {
        // Prompt for PIN before revealing when biometrics are disabled
        setPendingRevealCard(card);
        setPinInput("");
        setPinPromptVisible(true);
      }
    } catch (error) {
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
        const key = getCardKey(pendingRevealCard);
        setRevealedCards((prev) => ({ ...prev, [key]: true }));
        setPinPromptVisible(false);
        setPinInput("");
        setPendingRevealCard(null);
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
    setPendingRevealCard(null);
  };

  // Load cards when component mounts or when returning from other screens
  useEffect(() => {
    if (username && userPin) {
      // If cards were passed from AddCard, use them immediately
      if (route.params?.allCards) {
        setCards(route.params.allCards);
        // Clear the params to prevent reusing stale data
        navigation.setParams({ allCards: undefined });
      } else {
        loadCards();
      }
    }
  }, [username, userPin, route.params?.allCards]);

  // Add focus listener to refresh cards when returning to screen
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      if (username && userPin && !route.params?.allCards) {
        loadCards();
      }
    });

    return unsubscribe;
  }, [navigation, username, userPin]);

  // Handle receiving cards (either new card or all cards)
  useEffect(() => {
    if (allCards && userPin) {
      // Set all cards (existing + new)
      setCards(allCards);
      saveCards(allCards);
      // Clear the allCards from navigation params to prevent re-adding
      navigation.setParams({ allCards: null });
    } else if (newCard && userPin) {
      // Add the new card to our cards array with a unique ID (fallback for old flow)
      const updatedCards = [
        ...cards,
        { ...newCard, id: Date.now().toString() },
      ];
      setCards(updatedCards);
      saveCards(updatedCards);
      // Clear the newCard from navigation params to prevent re-adding
      navigation.setParams({ newCard: null });
    }
  }, [newCard, allCards, navigation, userPin]);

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

      setCards(loadedCards);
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

  const saveCards = async (cardsToSave) => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.reset({
        index: 0,
        routes: [{ name: "Login" }],
      });
      return;
    }

    try {
      // Use PIN-protected storage
      await SecureStorage.saveCardsWithPin(username, userPin, cardsToSave);
    } catch (error) {
      Alert.alert("Error", "Failed to save cards. Please try again.");
    }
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

  const formatCardDisplay = (cardNumber) => {
    return `${cardNumber}`;
  };

  const maskCardNumberShowLast4 = (cardNumber) => {
    const digits = (cardNumber || "").replace(/\D/g, "");
    if (!digits) return "";
    const maskedLen = Math.max(digits.length - 4, 0);
    const masked = "•".repeat(maskedLen) + digits.slice(-4);
    return masked.replace(/(.{4})/g, "$1 ").trim();
  };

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

  const confirmDeleteCard = async () => {
    if (!cardToDelete) return;
    try {
      const updatedCards = cards.filter((c) => c.id !== cardToDelete.id);
      await SecureStorage.saveCardsWithPin(username, userPin, updatedCards);
      setCards(updatedCards);
    } catch (error) {
      Alert.alert("Error", "Failed to delete card. Please try again.");
    } finally {
      setConfirmDeleteVisible(false);
      setCardToDelete(null);
    }
  };

  const handleCopyCardNumber = (cardNumber) => {
    Clipboard.setString(cardNumber);

    // Show the copied message with animation
    setShowCopiedMessage(true);

    // Fade in
    Animated.timing(copiedOpacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      // After fade in, wait and then fade out
      setTimeout(() => {
        Animated.timing(copiedOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => {
          setShowCopiedMessage(false);
        });
      }, 1000);
    });
  };

  // Memoized render function for better performance
  const renderCard = React.useCallback(
    ({ item }) => (
      <SwipeableCard item={item} onDelete={handleDeleteCard}>
        <TouchableOpacity
          onLongPress={
            isCardRevealed(item) ? () => handleEditCard(item) : undefined
          }
          delayLongPress={800}
          activeOpacity={0.95}
        >
          <View
            className="rounded-[14px] px-5 py-2"
            style={{
              width: 332,
              height: 170,
              backgroundColor: item.color.color,
            }}
          >
            <TouchableOpacity
              onPress={() =>
                isCardRevealed(item)
                  ? handleCopyCardNumber(item.cardNumber)
                  : toggleReveal(item)
              }
              activeOpacity={0.7}
            >
              <Text className="text-white text-[24px] mt-4 font-roboto-mono">
                {isCardRevealed(item)
                  ? formatCardDisplay(item.cardNumber)
                  : maskCardNumberShowLast4(item.cardNumber)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleCopyCardNumber(item.name)}
              activeOpacity={0.7}
            >
              <Text className="text-white mt-1 text-[16px] font-roboto-mono">
                {(item.name || "").toUpperCase()}
              </Text>
            </TouchableOpacity>

            <View className="flex-1 mt-10 relative">
              <View className="flex-row gap-20">
                {/* Column 1: VALID THRU */}
                <View className="flex-col">
                  <Text className="text-white text-[12px]">VALID THRU</Text>
                  <TouchableOpacity
                    onPress={() =>
                      isCardRevealed(item)
                        ? handleCopyCardNumber(item.validThru)
                        : toggleReveal(item)
                    }
                    activeOpacity={0.7}
                  >
                    <Text className="text-white text-[12px]">
                      {isCardRevealed(item)
                        ? item.validThru
                        : (item.validThru || "").replace(/\d/g, "•")}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Column 2: CVV */}
                <View className="flex-col">
                  <Text className="text-white text-[12px]">CVV</Text>
                  <TouchableOpacity
                    onPress={() =>
                      isCardRevealed(item)
                        ? handleCopyCardNumber(item.cvv)
                        : toggleReveal(item)
                    }
                    activeOpacity={0.7}
                  >
                    <Text className="text-white text-[12px]">
                      {isCardRevealed(item)
                        ? item.cvv
                        : (item.cvv || "").replace(/\d/g, "•")}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Eye icon to toggle reveal */}
              <View style={{ position: "absolute", right: 70, top: -1 }}>
                <TouchableOpacity
                  onPress={() => toggleReveal(item)}
                  activeOpacity={0.7}
                  style={{
                    backgroundColor: "rgba(0,0,0,0.25)",
                    padding: 6,
                    borderRadius: 12,
                  }}
                >
                  <EyeIcon open={isCardRevealed(item)} stroke="#ffffff" />
                </TouchableOpacity>
              </View>

              {/* Flag logo positioned absolutely at the right */}
              <View style={{ position: "absolute", right: 2, top: -12 }}>
                {item.flag && item.flag.image && (
                  <Image
                    source={item.flag.image}
                    className="w-16 h-16"
                    style={{ resizeMode: "contain" }}
                  />
                )}
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </SwipeableCard>
    ),
    [
      handleDeleteCard,
      handleEditCard,
      handleCopyCardNumber,
      formatCardDisplay,
      revealedCards,
    ]
  );

  // Check authentication before rendering
  if (!userPin) {
    return (
      <SafeAreaView className="flex-1">
        <StatusBar barStyle="light-content" />
        <View className="flex-1 items-center justify-center">
          <Text className="text-white text-lg font-poppins">
            Authentication required. Redirecting to login...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <StatusBar barStyle="light-content" />
      <View className="flex-1">
        {/* Header */}
        <Welcome
          username={username}
          navigation={navigation}
          userPin={userPin}
        />

        {/* Fixed Search Bar */}
        <View className="items-center justify-center">
          <View
            className={`flex-row items-center bg-[#1f1f1f] rounded-[15px] mt-5 border-2 border-[#3b3b3b] px-4`}
            style={{ width: 332, height: 54 }}
          >
            <TextInput
              placeholder="Search Your Cards"
              placeholderTextColor="#b6ccd7"
              autoCapitalize="none"
              className="flex-1 text-lg font-poppins text-white"
              cursorColor="#b6ccd7"
              style={{
                textAlignVertical: "center",
                paddingVertical: 0,
                height: "100%",
                includeFontPadding: false,
              }}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <View className="ml-2">
              <SearchIcon stroke="#b6ccd7" />
            </View>
          </View>
        </View>

        <View className="flex-1">
          {isLoading ? (
            <View className="flex-1 items-center justify-center">
              <Text className="text-white text-lg font-poppins">
                Loading cards...
              </Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={{ alignItems: "center" }}
              showsVerticalScrollIndicator={false}
            >
              {filteredCards.length > 0 ? (
                <>
                  <Text className="text-[#b6ccd7] text-sm text-center mb-4 mt-4 font-poppins">
                    Swipe left to delete • Long press to edit
                  </Text>
                  <View style={{ paddingTop: 10, paddingBottom: 20 }}>
                    {filteredCards.map((item, index) => (
                      <View key={item.id || index.toString()}>
                        {renderCard({ item })}
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <View
                  className="bg-[#49475b] rounded-[14px] mt-5 items-center justify-center"
                  style={{ width: 332, height: 170 }}
                >
                  <Text className="font-roboto text-white text-[15px]">
                    {searchQuery
                      ? "No cards match your search"
                      : "No cards added yet"}
                  </Text>
                </View>
              )}
            </ScrollView>
          )}
          <View className="items-center justify-center pb-16">
            <TouchableOpacity
              className="bg-[#304c71] w-[130px] h-[54px] rounded-full mt-5 items-center justify-center"
              onPress={() =>
                navigation.navigate("AddCard", {
                  username: username,
                  userPin: userPin,
                })
              }
            >
              <AddIcon stroke="#b6ccd7" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <InvalidModal
        visible={confirmDeleteVisible}
        title="Delete Card"
        description={
          cardToDelete
            ? `Are you sure you want to delete the card ending in ${(cardToDelete.cardNumber || "").slice(-4)}?`
            : ""
        }
        cancelText="Cancel"
        confirmText="Delete"
        destructive
        onCancel={() => {
          setConfirmDeleteVisible(false);
          setCardToDelete(null);
        }}
        onConfirm={confirmDeleteCard}
      />

      {/* PIN Prompt Modal for reveal when biometrics are disabled */}
      <Modal
        transparent
        visible={pinPromptVisible}
        animationType="fade"
        onRequestClose={handleCancelPinReveal}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.6)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: 320,
              backgroundColor: "#2a2a2a",
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.15)",
            }}
          >
            <Text className="text-white text-center text-base font-poppins-bold mb-2">
              Enter PIN
            </Text>
            <Text className="text-[#b6ccd7] text-center text-sm font-poppins mb-4">
              Please enter your PIN to view card details.
            </Text>
            <TextInput
              value={pinInput}
              onChangeText={setPinInput}
              placeholder="4-6 digit PIN"
              placeholderTextColor="#8a9ba8"
              secureTextEntry
              keyboardType="numeric"
              maxLength={6}
              className="bg-[#3b3b3b] rounded-lg px-4 py-3 text-white font-poppins text-center mb-4"
            />
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={handleCancelPinReveal}
                className="flex-1 bg-[#db4343] rounded-full py-2"
              >
                <Text className="text-white text-center justify-center font-poppins">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmPinReveal}
                disabled={(pinInput || "").length < 4}
                className={`flex-1 rounded-full items-center justify-center ${
                  (pinInput || "").length < 4 ? "bg-[#555]" : "bg-[#44a85c]"
                }`}
              >
                <Text className="text-white text-center font-poppins">
                  Verify
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Home;
