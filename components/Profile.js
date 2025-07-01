import {
  StyleSheet,
  Text,
  View,
  Image,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from "react-native";
import Svg, { Path, Rect, Circle, G } from "react-native-svg";
import React, { useState, useEffect } from "react";
import { BlurView } from "expo-blur";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import SecureStorage from "../utils/SecureStorage";

const ExportIcon = (props) => {
  return (
    <Svg
      width={25}
      height={25}
      viewBox="0 0 35 35"
      fill={props.fill || "#000000"}
    >
      <Path d="M17.5,23.1a1.25,1.25,0,0,1-1.25-1.25V3.154a1.25,1.25,0,0,1,2.5,0V21.848A1.25,1.25,0,0,1,17.5,23.1Z" />
      <Path
        d="M9.371,11.163a1.251,1.251,0,0,1-.884-2.134l6.751-6.751a3.2,3.2,0,0,1,4.524,0l6.752,6.751
       A1.25,1.25,0,0,1,24.746,10.8L18,4.046a.7.7,0,0,0-.99,0L10.254,10.8A1.243,1.243,0,0,1,9.371,11.163Z"
      />
      <Path
        d="M31.436,34.466H3.564A3.317,3.317,0,0,1,.25,31.153V22.415a1.25,1.25,0,0,1,2.5,0v8.738
       a.815.815,0,0,0,.814.813H31.436a.815.815,0,0,0,.814-.813V22.415a1.25,1.25,0,0,1,2.5,0v8.738
       A3.317,3.317,0,0,1,31.436,34.466Z"
      />
    </Svg>
  );
};

const SecurityIcon = (props) => {
  return (
    <Svg
      fill={props.fill || "#000000"}
      width={25}
      height={25}
      viewBox="0 0 24 24"
    >
      <Path d="M12,1L3,5V11C3,16.55 6.84,21.74 12,23C17.16,21.74 21,16.55 21,11V5L12,1M12,7C13.4,7 14.8,8.6 14.8,10V11.5C15.4,11.5 16,12.4 16,13V16C16,17.4 15.4,18 14.8,18H9.2C8.6,18 8,17.4 8,16V13C8,12.4 8.6,11.5 9.2,11.5V10C9.2,8.6 10.6,7 12,7M12,8.2C11.2,8.2 10.5,8.7 10.5,10V11.5H13.5V10C13.5,8.7 12.8,8.2 12,8.2Z" />
    </Svg>
  );
};

const Profile = ({ navigation, route }) => {
  const { username, userPin } = route.params || {};
  const [profileImage, setProfileImage] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [profileData, setProfileData] = useState({
    username: username,
    profileImage: null,
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authPin, setAuthPin] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [biometricInfo, setBiometricInfo] = useState({
    isSupported: false,
    isEnabled: false,
  });

  // Load profile data on component mount
  useEffect(() => {
    loadProfileData();
    loadBiometricInfo();
  }, []);

  const loadBiometricInfo = async () => {
    try {
      const biometricSupport = await SecureStorage.isBiometricSupported();
      const biometricEnabled = await SecureStorage.isBiometricEnabled(username);

      setBiometricInfo({
        isSupported: biometricSupport.isSupported,
        isEnabled: biometricEnabled,
      });
    } catch (error) {
      console.error("Error loading biometric info:", error);
    }
  };

  const loadProfileData = async () => {
    try {
      const savedProfile = await AsyncStorage.getItem(`profile_${username}`);
      if (savedProfile) {
        const parsedProfile = JSON.parse(savedProfile);
        setProfileData(parsedProfile);
        setProfileImage(parsedProfile.profileImage);
      }
    } catch (error) {
      // Error loading profile data
    }
  };

  const saveProfileData = async (newData) => {
    try {
      const updatedProfile = { ...profileData, ...newData };
      await AsyncStorage.setItem(
        `profile_${username}`,
        JSON.stringify(updatedProfile)
      );
      setProfileData(updatedProfile);
    } catch (error) {
      Alert.alert("Error", "Failed to save profile data");
    }
  };

  const pickImage = async () => {
    Alert.alert(
      "Select Image",
      "Choose how you want to select your profile picture",
      [
        { text: "Camera", onPress: () => openCamera() },
        { text: "Gallery", onPress: () => openGallery() },
        { text: "Cancel", style: "cancel" },
      ]
    );
  };

  const openCamera = async () => {
    setIsLoading(true);
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        allowsMultipleSelection: false,
      });

      if (!result.canceled && result.assets[0]) {
        const imageUri = result.assets[0].uri;
        setProfileImage(imageUri);
        await saveProfileData({ profileImage: imageUri });
      }
    } catch (error) {
      console.error("Error taking photo:", error);
      Alert.alert("Error", "Failed to take photo");
    } finally {
      setIsLoading(false);
    }
  };

  const openGallery = async () => {
    setIsLoading(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        allowsMultipleSelection: false,
      });

      if (!result.canceled && result.assets[0]) {
        const imageUri = result.assets[0].uri;
        setProfileImage(imageUri);
        await saveProfileData({ profileImage: imageUri });
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to select image");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportData = async () => {
    try {
      // Check if user PIN is available
      if (!userPin) {
        Alert.alert(
          "Authentication Required",
          "Please login again to export your cards data.",
          [
            {
              text: "OK",
              onPress: () => navigation.navigate("Login"),
            },
          ]
        );
        return;
      }

      // Show authentication modal
      setShowAuthModal(true);
    } catch (error) {
      console.error("Error initiating export:", error);
      Alert.alert("Error", "Failed to initiate export. Please try again.");
    }
  };

  const authenticateForExport = async () => {
    setIsAuthenticating(true);

    try {
      // First try biometric authentication if enabled
      if (biometricInfo.isEnabled) {
        try {
          const authenticatedPin =
            await SecureStorage.authenticateWithBiometrics(username);
          if (authenticatedPin) {
            setShowAuthModal(false);
            setAuthPin("");
            await performExport(authenticatedPin);
            return;
          }
        } catch (biometricError) {
          console.log("Biometric authentication failed, falling back to PIN");
          // Continue to PIN verification below
        }
      }

      // Fallback to PIN verification
      if (!authPin || authPin.length !== 4) {
        Alert.alert("Error", "Please enter your 4-digit PIN");
        setIsAuthenticating(false);
        return;
      }

      const isValidPin = await SecureStorage.validateUserPin(username, authPin);
      if (!isValidPin) {
        Alert.alert("Error", "Invalid PIN. Please try again.");
        setAuthPin("");
        setIsAuthenticating(false);
        return;
      }

      // PIN is valid, proceed with export
      setShowAuthModal(false);
      setAuthPin("");
      await performExport(authPin);
    } catch (error) {
      console.error("Authentication error:", error);
      Alert.alert("Error", "Authentication failed. Please try again.");
      setAuthPin("");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const tryBiometricAuth = async () => {
    if (!biometricInfo.isEnabled) {
      Alert.alert("Biometric Not Enabled", "Please use your PIN instead.");
      return;
    }

    setIsAuthenticating(true);

    try {
      const authenticatedPin =
        await SecureStorage.authenticateWithBiometrics(username);
      if (authenticatedPin) {
        setShowAuthModal(false);
        setAuthPin("");
        await performExport(authenticatedPin);
      }
    } catch (error) {
      console.error("Biometric authentication failed:", error);
      Alert.alert(
        "Biometric Authentication Failed",
        "Please use your PIN instead."
      );
    } finally {
      setIsAuthenticating(false);
    }
  };

  const performExport = async (validatedPin) => {
    try {
      setIsLoading(true);

      // Get cards data for this user from encrypted storage
      const cards = await SecureStorage.loadCardsWithPin(
        username,
        validatedPin
      );

      if (!cards || cards.length === 0) {
        Alert.alert("No Data", "No cards found to export.");
        return;
      }

      // Create CSV content
      const csvHeader = "Card Number,Name,Valid Thru,CVV,Brand\n";
      const csvRows = cards
        .map((card) => {
          // Clean the card number (remove spaces)
          const cleanCardNumber = card.cardNumber.replace(/\s/g, "");
          // Mask the card number for security (show only last 4 digits)
          const maskedCardNumber = `****-****-****-${cleanCardNumber.slice(-4)}`;

          const name = card.name || "";
          const validThru = card.validThru || "";
          const cvv = "***"; // Mask CVV for security
          const brand = card.flag ? card.flag.name : "";

          // Escape commas in data by wrapping in quotes
          return `"${maskedCardNumber}","${name}","${validThru}","${cvv}","${brand}"`;
        })
        .join("\n");

      const csvContent = csvHeader + csvRows;

      // Create filename with timestamp
      const timestamp = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format
      const filename = `cards_export_${username}_${timestamp}.csv`;

      // Create file path
      const fileUri = FileSystem.documentDirectory + filename;

      // Write CSV content to file
      await FileSystem.writeAsStringAsync(fileUri, csvContent, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      // Check if sharing is available
      const isAvailable = await Sharing.isAvailableAsync();

      if (isAvailable) {
        // Share/download the file
        await Sharing.shareAsync(fileUri, {
          mimeType: "text/csv",
          dialogTitle: "Export Cards Data",
          UTI: "public.comma-separated-values-text",
        });

        Alert.alert(
          "Export Successful",
          `Your cards data has been exported as ${filename}. Check your downloads or share destination.`
        );
      } else {
        Alert.alert(
          "Export Complete",
          `Your cards data has been saved as ${filename} in the app's document directory.`
        );
      }
    } catch (error) {
      console.error("Error exporting data:", error);
      Alert.alert("Error", "Failed to export cards data. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: () => navigation.navigate("Login"),
      },
    ]);
  };

  return (
    <View className="flex-1 mt-16 px-6 items-center">
      {/* Header */}
      <View className="items-center mb-8">
        <Text className="text-[#b3c6d4] mt-16 text-[32px] font-poppins-bold">
          Profile
        </Text>
        <View className="w-16 h-0.5 mt-[-2] bg-[#b3c6d4]"></View>
      </View>

      {/* Profile Image and Name */}
      <View className="items-center flex-col justify-center mb-8">
        <TouchableOpacity
          onPress={pickImage}
          className="w-24 h-24 rounded-full bg-gray-300 mb-4 overflow-hidden relative"
        >
          {isLoading ? (
            <View className="w-full h-full justify-center items-center bg-gray-400">
              <ActivityIndicator size="small" color="#ffffff" />
            </View>
          ) : (
            <Image
              source={{ uri: profileImage }}
              className="w-full h-full"
              resizeMode="cover"
            />
          )}
        </TouchableOpacity>
        <Text className="text-white text-[20px] font-poppins-bold">
          {username}
        </Text>
        <TouchableOpacity onPress={pickImage}>
          <Text className="text-blue-400 text-sm mt-1">
            Tap to change photo
          </Text>
        </TouchableOpacity>
      </View>

      {/* Action Buttons */}
      <BlurView
        intensity={10}
        tint="dark"
        className="rounded-2xl py-4 flex flex-col justify-center items-center"
        style={{
          backgroundColor: "rgba(10, 25, 50, 0.4)",
          borderWidth: 2,
          borderColor: "rgba(70, 130, 180, 0.25)",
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
        <TouchableOpacity
          onPress={handleExportData}
          className="flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3"
          style={{ width: 285 }}
        >
          <ExportIcon fill="#b6ccd7" />
          <Text
            className="flex-1 text-lg font-poppins ml-2 text-[#b6ccd7]"
            style={{ height: 45, textAlignVertical: "center" }}
          >
            Export Data
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            if (!userPin) {
              Alert.alert(
                "Authentication Required",
                "Please login again to access security settings.",
                [
                  {
                    text: "OK",
                    onPress: () => navigation.navigate("Login"),
                  },
                ]
              );
              return;
            }
            navigation.navigate("SecuritySettings", {
              username: username,
              userPin: userPin,
            });
          }}
          className="flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3"
          style={{ width: 285 }}
        >
          <SecurityIcon fill="#b6ccd7" />
          <Text
            className="flex-1 text-lg font-poppins ml-2 text-[#b6ccd7]"
            style={{ height: 45, textAlignVertical: "center" }}
          >
            Security Settings
          </Text>
        </TouchableOpacity>

        <View className="flex-row gap-4 mb-4 max-w-[285px]">
          <TouchableOpacity
            onPress={() => {
              navigation.navigate("Home", {
                username: username,
                userPin: userPin,
              });
            }}
            className="flex-1 bg-[#00c851] rounded-[15px] py-3 items-center justify-center"
          >
            <Text className="text-lg text-white text-center font-poppins-bold">
              DONE
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleLogout}
            className="flex-1 bg-[#ff914d] rounded-[15px] py-3 items-center justify-center"
          >
            <Text className="text-lg font-poppins text-black text-center">
              Log Out
            </Text>
          </TouchableOpacity>
        </View>
      </BlurView>

      {/* Authentication Modal */}
      <Modal
        visible={showAuthModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setShowAuthModal(false);
          setAuthPin("");
        }}
      >
        <View className="flex-1 justify-center items-center bg-black/50">
          <BlurView
            intensity={20}
            tint="dark"
            className="rounded-2xl p-6 mx-4"
            style={{
              backgroundColor: "rgba(10, 25, 50, 0.9)",
              borderWidth: 1,
              borderColor: "rgba(70, 130, 180, 0.3)",
              minWidth: 300,
            }}
          >
            <Text className="text-white text-xl font-poppins-bold text-center mb-4">
              Authentication Required
            </Text>

            <Text className="text-[#b6ccd7] text-center mb-6">
              Please authenticate to export your cards data
            </Text>

            {biometricInfo.isEnabled && (
              <TouchableOpacity
                onPress={tryBiometricAuth}
                disabled={isAuthenticating}
                className="bg-[#00c851] rounded-[15px] py-3 mb-4 flex-row items-center justify-center"
              >
                {isAuthenticating ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <>
                    <SecurityIcon fill="#ffffff" />
                    <Text className="text-white font-poppins-bold ml-2">
                      Use Biometric
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            <Text className="text-[#b6ccd7] text-center mb-3">
              {biometricInfo.isEnabled
                ? "Or enter your PIN:"
                : "Enter your PIN:"}
            </Text>

            <TextInput
              value={authPin}
              onChangeText={setAuthPin}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor="#666"
              secureTextEntry
              keyboardType="numeric"
              maxLength={4}
              className="bg-[#3b3b3b] text-white p-3 rounded-[10px] mb-4 text-center text-lg font-poppins"
            />

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  setShowAuthModal(false);
                  setAuthPin("");
                }}
                disabled={isAuthenticating}
                className="flex-1 bg-[#6c757d] rounded-[15px] py-3"
              >
                <Text className="text-white font-poppins text-center">
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={authenticateForExport}
                className={`flex-1 rounded-[15px] py-3 bg-[#007bff]`}
              >
                {isAuthenticating ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text className="flex-1 text-white font-poppins text-center">
                    Verify
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </BlurView>
        </View>
      </Modal>
    </View>
  );
};

export default Profile;
