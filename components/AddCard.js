import {
  SafeAreaView,
  StatusBar,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  Alert,
} from "react-native";
import React, { useState, useEffect } from "react";
import Welcome from "./Welcome";
import { BlurView } from "expo-blur";
import { Image } from "react-native";
import InvalidModal from "./InvalidModal";
import SecureStorage from "../utils/SecureStorage";

const COLORS = [
  { name: "Dark Purple", color: "#49475b" },
  { name: "Blue", color: "#3498db" },
  { name: "Green", color: "#2ecc71" },
  { name: "Miller Pink", color: "#ff90b3" },
  { name: "Orange", color: "#f39c12" },
  { name: "Claret", color: "#89043d" },
  { name: "Dark Orange", color: "#d35400" },
  { name: "Dark Red", color: "#c0392b" },
  { name: "Dark Teal", color: "#16a085" },
  { name: "Dark Purple", color: "#8e44ad" },
  { name: "Perussian Blue", color: "#1c3041" },
  { name: "Lapiz Lazuli", color: "#335c81" },
  { name: "Charcoal", color: "#2e4057" },
  { name: "Lavender", color: "#a594f9" },
  { name: "Brown", color: "#4c2719" },
  { name: "Space Cadet", color: "#3d315b" },
];

const FLAGS = [
  {
    name: "Visa",
    image: require("../assets/brandIcons/visa.png"),
  },
  {
    name: "Mastercard",
    image: require("../assets/brandIcons/mastercard.png"),
  },
  {
    name: "Maestro",
    image: require("../assets/brandIcons/maestro.png"),
  },
  {
    name: "American Express",
    image: require("../assets/brandIcons/amex.png"),
  },
  {
    name: "Discover",
    image: require("../assets/brandIcons/discover.png"),
  },
  {
    name: "UnionPay",
    image: require("../assets/brandIcons/UnionPay.png"),
  },
  {
    name: "JCB",
    image: require("../assets/brandIcons/JCB.png"),
  },
  {
    name: "Diners Club",
    image: require("../assets/brandIcons/diners.png"),
  },
  {
    name: "RuPay",
    image: require("../assets/brandIcons/RuPay.png"),
  },
  {
    name: "Mir",
    image: require("../assets/brandIcons/Mir.png"),
  },
  {
    name: "Alipay",
    image: require("../assets/brandIcons/Alipay.png"),
  },
  {
    name: "PayPal",
    image: require("../assets/brandIcons/paypal.png"),
  },
  {
    name: "Elo",
    image: require("../assets/brandIcons/elo.png"),
  },
  {
    name: "Hiper",
    image: require("../assets/brandIcons/hiper.png"),
  },
  {
    name: "Hipercard",
    image: require("../assets/brandIcons/hipercard.png"),
  },
];

const AddCard = ({ route, navigation }) => {
  const [focusedField, setFocusedField] = useState(null);
  const [cardNumber, setCardNumber] = useState("");
  const [name, setName] = useState("");
  const [validThru, setValidThru] = useState("");
  const [cvv, setCvv] = useState("");
  const [flag, setFlag] = useState("");
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);
  const [colorModalVisible, setColorModalVisible] = useState(false);
  const [flagModalVisible, setFlagModalVisible] = useState(false);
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
    }
  }, [editCard]);

  const loadExistingCards = async () => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.navigate("Login");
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
        navigation.navigate("Login");
      }
    }
  };

  const handleAddCard = async () => {
    if (!userPin) {
      Alert.alert("Error", "Authentication required. Please login again.");
      navigation.navigate("Login");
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
    // Remove all non-digit characters
    const raw = input.replace(/\D/g, "");

    // Limit to 16 digits
    const trimmed = raw.slice(0, 16);

    // Add space after every 4 digits
    const formatted = trimmed.replace(/(.{4})/g, "$1 ").trim();

    setCardNumber(formatted);
  };

  const openColorModal = () => {
    setColorModalVisible(true);
  };

  const openFlagModal = () => {
    setFlagModalVisible(true);
  };

  const selectColor = (color) => {
    setSelectedColor(color);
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
        <Welcome username={username} navigation={navigation} />

        <View className="items-center justify-center">
          <Text className="text-[#b3c6d4] text-[24px] mt-5 font-poppins-bold">
            {editCard ? "Edit Card" : "Add New Card"}
          </Text>

          <View className="w-[100px] h-[5px] bg-[#b3c6d4] rounded-full mb-auto" />

          <View
            className="rounded-[14px] px-5 py-2 mt-8"
            style={{
              width: 332,
              height: 170,
              backgroundColor: selectedColor.color,
            }}
          >
            <Text className="text-white text-[24px] mt-4 font-roboto-mono">
              {formatCardDisplay(cardNumber)}
            </Text>

            <Text className={`text-white mt-1 text-[16px] font-roboto-mono`}>
              {name === "" ? "ABC NAME" : name.toUpperCase()}
            </Text>

            <View className="flex-1 mt-10 relative">
              <View className="flex-row gap-20">
                {/* Column 1: VALID THRU */}
                <View className="flex-col ">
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
              className={`flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3 ${
                focusedField === "name" ? "border-2 border-white" : ""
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
                className={`flex-1 justify-center bg-[#3b3b3b] rounded-[15px] px-2 ${
                  focusedField === "validThru" ? "border-2 border-white" : ""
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
                className={`flex-1 flex-row items-center bg-[#3b3b3b] rounded-[15px] px-3 ${
                  focusedField === "cvv" ? "border-2 border-white" : ""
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
              <View
                className={`flex-1 flex-row items-center bg-[#3b3b3b] rounded-[15px] px-2`}
              >
                <TouchableOpacity
                  onPress={openColorModal}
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
                    {selectedColor.name}
                  </Text>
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

      {/* Invalid Card Modal */}
      <InvalidModal
        visible={invalidModalVisible}
        onClose={() => setInvalidModalVisible(false)}
      />
    </SafeAreaView>
  );
};

export default AddCard;
