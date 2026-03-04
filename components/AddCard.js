import {
  StatusBar,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import React, { useState, useEffect } from "react";
import Welcome from "./Welcome";
import { BlurView } from "expo-blur";
import InvalidModal from "./InvalidModal";
import SecureStorage from "../utils/SecureStorage";
import { COLORS, FLAGS, CARD_SKINS } from "../constants";
import detectCardBrand from "../utils/detectCardBrand";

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
  const [skinCarouselVisible, setSkinCarouselVisible] = useState(false);
  const [invalidModalVisible, setInvalidModalVisible] = useState(false);
  const [existingCards, setExistingCards] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const { username, userPin, editCard } = route.params;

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
  };

  const handleCardNumberChange = (input) => {
    const raw = input.replace(/\D/g, "");
    const trimmed = raw.slice(0, 16);
    const formatted = trimmed.replace(/(.{4})/g, "$1 ").trim();

    setCardNumber(formatted);

    const detectedBrand = detectCardBrand(trimmed);
    if (detectedBrand) {
      const matched = FLAGS.find((f) => f.name === detectedBrand);
      if (matched) setFlag(matched);
    } else {
      setFlag("");
    }
  };

  const openColorModal = () => {
    setColorModalVisible(true);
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

  const formatCardDisplay = (number) => {
    const cleanNumber = number.replace(/\D/g, ""); // Remove non-digits
    const padded = (cleanNumber + "XXXXXXXXXXXXXXXX").slice(0, 16); // Ensure 16 characters
    return padded.replace(/(.{4})/g, "$1 ").trim(); // Add spaces every 4 digits
  };

  const formatExpiryDisplay = (value) => {
    const clean = value.replace(/\D/g, ""); // remove non-digits
    const padded = (clean + "XXXX").slice(0, 4); // ensure 4 characters
    return padded.replace(/(.{2})/, "$1/"); // insert slash after 2 digits
  };

  return (
    <SafeAreaView className="flex-1">
      <StatusBar barStyle="light-content" />
      <View className="flex-1">
        <Welcome username={username} navigation={navigation} userPin={userPin} />

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={{ alignItems: "center", paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
        <View className="items-center justify-center">
          <Text className="text-[#b3c6d4] text-[24px] mt-5 font-poppins-bold">
            {editCard ? "Edit Card" : "Add New Card"}
          </Text>

          <View className="w-[100px] h-[5px] bg-[#b3c6d4] rounded-full mb-auto" />

          <View
            className="rounded-[14px] mt-8 overflow-hidden"
            style={{ width: 332, height: 170 }}
          >
            {/* Skin image layer or solid color */}
            {selectedSkin && selectedSkin.image ? (
              <Image
                source={selectedSkin.image}
                style={{
                  position: "absolute",
                  width: 332,
                  height: 170,
                  borderRadius: 14,
                }}
                resizeMode="cover"
              />
            ) : (
              <View
                style={{
                  position: "absolute",
                  width: 332,
                  height: 170,
                  backgroundColor: selectedColor.color,
                  borderRadius: 14,
                }}
              />
            )}

            {/* Card content overlay */}
            <View className="px-5 py-2" style={{ flex: 1 }}>
              <Text className="text-white text-[24px] mt-4 font-roboto-mono">
                {formatCardDisplay(cardNumber)}
              </Text>

              <Text className="text-white mt-1 text-[16px] font-roboto-mono">
                {name === "" ? "ABC NAME" : name.toUpperCase()}
              </Text>

              <View className="flex-1 mt-10 relative">
                <View className="flex-row gap-20">
                  {/* Column 1: VALID THRU */}
                  <View className="flex-col">
                    <Text className="text-white text-[12px]">VALID THRU</Text>
                    <Text className="text-white text-[12px]">
                      {formatExpiryDisplay(validThru)}
                    </Text>
                  </View>

                  {/* Column 2: CVV */}
                  <View className="flex-col">
                    <Text className="text-white text-[12px]">CVV</Text>
                    <Text className="text-white text-[12px]">
                      {cvv === "" ? "XXX" : cvv}
                    </Text>
                  </View>
                </View>

                {/* Flag logo positioned absolutely at the right */}
                <View style={{ position: "absolute", right: 2, top: -12 }}>
                  {flag && flag.image && (
                    <Image
                      source={flag.image}
                      className="w-16 h-16"
                      style={{ resizeMode: "contain" }}
                    />
                  )}
                </View>
              </View>
            </View>
          </View>

          <BlurView
            intensity={10}
            tint="dark"
            className="rounded-2xl px-8 py-4 flex flex-col justify-center items-center mt-8"
            style={{
              backgroundColor: "rgba(10, 25, 50, 0.4)", // modern navy blue glass tint
              borderWidth: 2,
              borderColor: "rgba(70, 130, 180, 0.25)", // steel blue border
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.25,
              shadowRadius: 30,
              elevation: 12,
              width: 332,
              height: "auto",
              overflow: "hidden",
            }}
          >
            <View
              className={`flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3 ${focusedField === "cardNumber" ? "border-2 border-white" : ""}`}
              style={{ width: 285 }}
            >
              <TextInput
                placeholder="Card Number"
                placeholderTextColor="#b6ccd7"
                value={cardNumber}
                onChangeText={handleCardNumberChange}
                autoCapitalize="none"
                keyboardType="numeric"
                maxLength={19}
                className="flex-1 text-lg font-poppins ml-2"
                onFocus={() => setFocusedField("cardNumber")}
                onBlur={() => setFocusedField(null)}
                style={{
                  height: 45,
                  color: "white",
                  textAlignVertical: "center",
                  includeFontPadding: false,
                  paddingTop: 0,
                  paddingBottom: 0,
                }}
              />
            </View>

            {/* Name Field (Single input) */}
            <View
              className={`flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3 ${focusedField === "name" ? "border-2 border-white" : ""
                }`}
              style={{ width: 285 }}
            >
              <TextInput
                placeholder="Enter Name"
                placeholderTextColor="#b6ccd7"
                value={name}
                onChangeText={setName}
                keyboardType="default"
                maxLength={20}
                className="flex-1 text-lg font-poppins ml-2"
                onFocus={() => setFocusedField("name")}
                onBlur={() => setFocusedField(null)}
                style={{
                  height: 45,
                  color: "white",
                  textAlignVertical: "center",
                  includeFontPadding: false,
                  paddingTop: 0,
                  paddingBottom: 0,
                }}
              />
            </View>

            {/* Valid Thru + CVV Fields (Side-by-side but inside same 285px container) */}
            <View className="flex-row gap-4 mb-4" style={{ width: 285 }}>
              {/* Valid Thru Field */}
              <View
                className={`flex-1 justify-center bg-[#3b3b3b] rounded-[15px] px-2 ${focusedField === "validThru" ? "border-2 border-white" : ""
                  }`}
              >
                <TextInput
                  placeholder="MM/YY"
                  placeholderTextColor="#b6ccd7"
                  value={validThru}
                  onChangeText={handleValidThruChange}
                  keyboardType="numeric"
                  maxLength={5}
                  className="flex-1 text-lg font-poppins ml-2"
                  onFocus={() => setFocusedField("validThru")}
                  onBlur={() => setFocusedField(null)}
                  style={{
                    height: 45,
                    color: "white",
                    textAlignVertical: "center",
                    includeFontPadding: false,
                    paddingTop: 0,
                    paddingBottom: 0,
                  }}
                />
              </View>

              {/* CVV Field */}
              <View
                className={`flex-1 flex-row items-center bg-[#3b3b3b] rounded-[15px] px-3 ${focusedField === "cvv" ? "border-2 border-white" : ""
                  }`}
              >
                <TextInput
                  placeholder="CVV"
                  placeholderTextColor="#b6ccd7"
                  value={cvv}
                  onChangeText={setCvv}
                  keyboardType="numeric"
                  maxLength={5}
                  className="flex-1 text-lg font-poppins ml-2"
                  onFocus={() => setFocusedField("cvv")}
                  onBlur={() => setFocusedField(null)}
                  style={{
                    height: 45,
                    color: "white",
                    textAlignVertical: "center",
                    includeFontPadding: false,
                    paddingTop: 0,
                    paddingBottom: 0,
                  }}
                />
              </View>
            </View>

            <View className="flex-row gap-4 mb-4" style={{ width: 285 }}>
              {/* Card Skin Button */}
              <View
                className={`flex-1 flex-row items-center bg-[#3b3b3b] rounded-[15px] px-2`}
              >
                <TouchableOpacity
                  onPress={() => setSkinCarouselVisible(true)}
                  className="flex-1 flex-row items-center justify-between"
                  style={{ height: 45 }}
                >
                  <Text className="text-[#b6ccd7] text-lg font-poppins ml-2">
                    Card Skin
                  </Text>
                  <View className="flex-row items-center gap-2 mr-1">
                    {selectedSkin && selectedSkin.image ? (
                      <Image
                        source={selectedSkin.image}
                        style={{ width: 28, height: 18, borderRadius: 3 }}
                        resizeMode="cover"
                      />
                    ) : (
                      <View
                        style={{
                          width: 28,
                          height: 18,
                          borderRadius: 3,
                          backgroundColor: selectedColor.color,
                        }}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              </View>

              {/* Flag Field */}
              <View
                className={`flex-1 flex-row items-center bg-[#3b3b3b] rounded-[15px] px-2`}
              >
                <TouchableOpacity
                  onPress={openFlagModal}
                  className="flex-1 text-lg font-poppins ml-2"
                  style={{
                    height: 45,
                    textAlignVertical: "center",
                    includeFontPadding: false,
                    paddingTop: 0,
                    paddingBottom: 0,
                  }}
                >
                  <Text className="text-[#b6ccd7] mt-3 text-lg font-poppins">
                    {flag ? flag.name : "Flag"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Done Button */}
            <TouchableOpacity
              onPress={handleAddCard}
              className={`${isLoading ? "bg-[#66bb6a]" : "bg-[#00c851]"} rounded-full py-3`}
              disabled={isLoading}
            >
              <Text className="text-lg text-white text-center font-poppins-bold w-[200px]">
                {isLoading ? "SAVING..." : editCard ? "UPDATE" : "DONE"}
              </Text>
            </TouchableOpacity>
          </BlurView>
        </View>
          </ScrollView>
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
          style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
        >
          <View
            className="bg-[#2a2a2a] rounded-3xl p-5"
            style={{
              width: "80%",
              maxWidth: 350,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.2)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 10,
              elevation: 8,
            }}
          >
            <Text className="text-white text-xl font-poppins-bold mb-4 text-center">
              Select Card Color
            </Text>

            <View className="flex-row flex-wrap justify-center gap-3 mb-5">
              {COLORS.map((colorObj, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => selectColor(colorObj)}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 25,
                    backgroundColor: colorObj.color,
                    borderWidth: selectedColor.color === colorObj.color ? 3 : 1,
                    borderColor:
                      selectedColor.color === colorObj.color
                        ? "white"
                        : "rgba(255,255,255,0.3)",
                  }}
                />
              ))}
            </View>

            <TouchableOpacity
              onPress={() => setColorModalVisible(false)}
              className="bg-[#3b3b3b] rounded-full py-3 mt-2"
            >
              <Text className="text-white text-center font-poppins">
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
          style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
        >
          <View
            className="bg-[#2a2a2a] rounded-3xl p-5"
            style={{
              width: "80%",
              maxWidth: 350,
              maxHeight: 350,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.2)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 10,
              elevation: 8,
            }}
          >
            <Text className="text-white text-xl font-poppins-bold mb-4 text-center">
              Select Flag
            </Text>

            <ScrollView>
              <View className="flex-row flex-wrap justify-between px-4">
                {FLAGS.map((flag, index) => (
                  <TouchableOpacity
                    key={index}
                    onPress={() => selectFlag(flag)}
                    className="w-[30%] items-center mb-4"
                  >
                    <Image
                      source={flag.image}
                      className="w-16 h-16"
                      style={{ resizeMode: "contain" }}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setFlagModalVisible(false)}
              className="bg-[#3b3b3b] rounded-full py-3 mt-2"
            >
              <Text className="text-white text-center font-poppins">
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

      {/* Card Skin Carousel Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={skinCarouselVisible}
        onRequestClose={() => setSkinCarouselVisible(false)}
      >
        <TouchableOpacity
          style={{ flex: 1 }}
          activeOpacity={1}
          onPress={() => setSkinCarouselVisible(false)}
        >
          <View style={{ flex: 1, justifyContent: "flex-end" }}>
            <TouchableOpacity activeOpacity={1}>
              <View
                style={{
                  backgroundColor: "#1e1e2e",
                  borderTopLeftRadius: 24,
                  borderTopRightRadius: 24,
                  paddingTop: 12,
                  paddingBottom: 32,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.1)",
                }}
              >
                {/* Handle bar */}
                <View
                  style={{
                    width: 40,
                    height: 4,
                    backgroundColor: "rgba(255,255,255,0.3)",
                    borderRadius: 2,
                    alignSelf: "center",
                    marginBottom: 16,
                  }}
                />

                <Text
                  style={{
                    color: "white",
                    fontSize: 16,
                    fontFamily: "Poppins_700Bold",
                    textAlign: "center",
                    marginBottom: 16,
                  }}
                >
                  Choose Card Skin
                </Text>

                <FlatList
                  data={CARD_SKINS}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => {
                    const isSelected = selectedSkin?.id === item.id;
                    const isDefault = item.id === "default";
                    return (
                      <TouchableOpacity
                        onPress={() => {
                          if (isDefault) {
                            setSkinCarouselVisible(false);
                            // Small delay so the carousel closes before the color modal opens
                            setTimeout(() => setColorModalVisible(true), 300);
                          } else {
                            setSelectedSkin(item);
                            setSkinCarouselVisible(false);
                          }
                        }}
                        style={{ alignItems: "center", gap: 8 }}
                      >
                        <View
                          style={{
                            width: 140,
                            height: 88,
                            borderRadius: 10,
                            overflow: "hidden",
                            borderWidth: isSelected ? 3 : 1.5,
                            borderColor: isSelected
                              ? "#4fc3f7"
                              : "rgba(255,255,255,0.2)",
                          }}
                        >
                          {item.image ? (
                            <Image
                              source={item.image}
                              style={{ width: 140, height: 88 }}
                              resizeMode="cover"
                            />
                          ) : (
                            /* "Select Color" tile — shows a 3×2 grid of color swatches */
                            <View
                              style={{
                                flex: 1,
                                backgroundColor: "#2a2a3e",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                              }}
                            >
                              <View style={{ flexDirection: "row", gap: 5 }}>
                                {COLORS.slice(0, 3).map((c) => (
                                  <View
                                    key={c.color}
                                    style={{
                                      width: 20,
                                      height: 20,
                                      borderRadius: 10,
                                      backgroundColor: c.color,
                                    }}
                                  />
                                ))}
                              </View>
                              <View style={{ flexDirection: "row", gap: 5 }}>
                                {COLORS.slice(3, 6).map((c) => (
                                  <View
                                    key={c.color}
                                    style={{
                                      width: 20,
                                      height: 20,
                                      borderRadius: 10,
                                      backgroundColor: c.color,
                                    }}
                                  />
                                ))}
                              </View>
                              <Text
                                style={{
                                  color: "rgba(255,255,255,0.7)",
                                  fontSize: 10,
                                  fontFamily: "Poppins_400Regular",
                                  marginTop: 2,
                                }}
                              >
                                Select Color
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text
                          style={{
                            color: isSelected ? "#4fc3f7" : "#b6ccd7",
                            fontSize: 12,
                            fontFamily: isSelected
                              ? "Poppins_700Bold"
                              : "Poppins_400Regular",
                          }}
                        >
                          {isDefault ? "Color" : item.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  }}
                />
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

export default AddCard;
