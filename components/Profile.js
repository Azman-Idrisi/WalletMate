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
import * as DocumentPicker from "expo-document-picker";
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

const ImportIcon = (props) => {
  return (
    <Svg
      width={25}
      height={25}
      viewBox="0 0 35 35"
      fill={props.fill || "#000000"}
    >
      <Path d="M17.5,11.9a1.25,1.25,0,0,1,1.25,1.25V31.846a1.25,1.25,0,0,1-2.5,0V13.152A1.25,1.25,0,0,1,17.5,11.9Z" />
      <Path
        d="M25.629,23.837a1.251,1.251,0,0,1,.884,2.134l-6.751,6.751a3.2,3.2,0,0,1-4.524,0l-6.752-6.751
       A1.25,1.25,0,0,1,10.254,24.2L17,30.954a.7.7,0,0,0,.99,0L24.746,24.2A1.243,1.243,0,0,1,25.629,23.837Z"
      />
      <Path
        d="M31.436,10.466H3.564A3.317,3.317,0,0,1,.25,7.153V.415a1.25,1.25,0,0,1,2.5,0v6.738
       a.815.815,0,0,0,.814.813H31.436a.815.815,0,0,0,.814-.813V.415a1.25,1.25,0,0,1,2.5,0v6.738
       A3.317,3.317,0,0,1,31.436,10.466Z"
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
  const [selectedBackupContent, setSelectedBackupContent] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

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

  const handleImportData = async () => {
    try {
      // Check if user PIN is available
      if (!userPin) {
        Alert.alert(
          "Authentication Required",
          "Please login again to import backup data.",
          [
            {
              text: "OK",
              onPress: () => navigation.navigate("Login"),
            },
          ]
        );
        return;
      }

      // Pick backup file
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "*/*"],
        copyToCacheDirectory: false,
      });

      console.log("DocumentPicker result:", result);

      // Check if user cancelled
      if (result.canceled === true || result.type === "cancel") {
        return;
      }

      // Handle both old and new DocumentPicker API formats
      const selectedFile =
        result.assets && result.assets[0] ? result.assets[0] : result;
      const fileName = selectedFile.name || selectedFile.filename || "";
      const fileUri = selectedFile.uri;

      console.log("Selected file:", { fileName, fileUri });

      // Check if we have a valid file
      if (!fileUri) {
        Alert.alert("Error", "No file was selected. Please try again.");
        return;
      }

      // Check file extension - be more flexible with file validation
      if (fileName && !fileName.toLowerCase().endsWith(".json")) {
        Alert.alert(
          "Invalid File Type",
          "Please select a valid CardApp backup file (.json). If your file is correct but has a different extension, try renaming it to end with .json"
        );
        return;
      }

      // Read file content
      const fileContent = await FileSystem.readAsStringAsync(fileUri);

      // Basic validation of file content
      if (!fileContent || fileContent.trim().length === 0) {
        Alert.alert("Error", "The selected file appears to be empty.");
        return;
      }

      // Try to parse as JSON to validate it's a valid backup file
      try {
        const parsedContent = JSON.parse(fileContent);
        if (!parsedContent.isCardAppBackup) {
          Alert.alert(
            "Invalid Backup File",
            "This doesn't appear to be a valid CardApp backup file. Please select the correct backup file."
          );
          return;
        }
      } catch (parseError) {
        Alert.alert(
          "Invalid File Format",
          "The selected file is not a valid JSON backup file. Please select a proper CardApp backup file."
        );
        return;
      }

      // Show authentication modal for import
      setSelectedBackupContent(fileContent);
      setIsImporting(true);
      setShowAuthModal(true);
    } catch (error) {
      console.error("Error selecting backup file:", error);
      Alert.alert("Error", "Failed to select backup file. Please try again.");
    }
  };

  const authenticateForOperation = async () => {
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
            if (isImporting) {
              await performImport(authenticatedPin);
            } else {
              await performExport(authenticatedPin);
            }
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

      // PIN is valid, proceed with operation
      setShowAuthModal(false);
      setAuthPin("");
      if (isImporting) {
        await performImport(authPin);
      } else {
        await performExport(authPin);
      }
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
        if (isImporting) {
          await performImport(authenticatedPin);
        } else {
          await performExport(authenticatedPin);
        }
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
      console.log("Starting backup export process...");

      // Get cards data for this user from encrypted storage
      const cards = await SecureStorage.loadCardsWithPin(
        username,
        validatedPin
      );

      if (!cards || cards.length === 0) {
        Alert.alert("No Data", "No cards found to export.");
        return;
      }

      console.log(`Found ${cards.length} cards to export`);

      // Create user-agnostic backup data with metadata (no username/PIN dependency)
      const backupData = {
        version: "2.0", // Updated version for user-agnostic backups
        exportDate: new Date().toISOString(),
        cardsCount: cards.length,
        cards: cards,
        appName: "CardApp",
      };

      // Create a user-agnostic backup (no username/PIN encryption)
      console.log("Creating portable backup...");
      const portableBackup =
        await SecureStorage.createPortableBackup(backupData);

      // Create filename with timestamp (no username)
      const timestamp = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format
      const filename = `cardapp_backup_${timestamp}.json`;

      // Create temporary file in cache directory for sharing
      const tempFileUri = FileSystem.cacheDirectory + filename;
      console.log("Creating temporary backup file:", tempFileUri);

      // Write portable backup content to temporary file
      await FileSystem.writeAsStringAsync(tempFileUri, portableBackup, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      // Verify file was created
      const fileInfo = await FileSystem.getInfoAsync(tempFileUri);
      console.log("Temporary file created successfully:", fileInfo);

      // Check if sharing is available on this platform
      const isAvailable = await Sharing.isAvailableAsync();

      if (isAvailable) {
        // Open share dialog to let user choose where to save
        console.log("Opening share dialog...");
        await Sharing.shareAsync(tempFileUri, {
          mimeType: "application/json",
          dialogTitle: "Save CardApp Backup",
          UTI: "public.json",
        });

        Alert.alert(
          "Backup Ready",
          `Your backup file (${filename}) is ready to save. Choose your preferred location in the share dialog. This file contains all your card data and can be imported into any CardApp account. Keep this file secure!`
        );
      } else {
        // Fallback: Save to app's document directory
        console.log("Sharing not available, saving to app directory...");
        const backupDir = FileSystem.documentDirectory + "WalletMate_Backups/";

        // Create backup directory if it doesn't exist
        const backupDirInfo = await FileSystem.getInfoAsync(backupDir);
        if (!backupDirInfo.exists) {
          await FileSystem.makeDirectoryAsync(backupDir, {
            intermediates: true,
          });
        }

        // Copy from temp to permanent location
        const permanentFileUri = backupDir + filename;
        await FileSystem.copyAsync({
          from: tempFileUri,
          to: permanentFileUri,
        });

        Alert.alert(
          "Backup Saved",
          `Your backup has been saved as ${filename} in the app's WalletMate_Backups folder. This file contains all your card data and can be imported into any CardApp account. Keep this file secure!`
        );
      }

      // Clean up temporary file
      try {
        await FileSystem.deleteAsync(tempFileUri, { idempotent: true });
      } catch (cleanupError) {
        console.log("Could not clean up temporary file:", cleanupError);
      }
    } catch (error) {
      console.error("Error creating backup:", error);
      Alert.alert("Export Error", `Failed to create backup: ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const performImport = async (validatedPin) => {
    try {
      setIsLoading(true);

      if (!selectedBackupContent) {
        Alert.alert("Error", "No backup file selected.");
        return;
      }

      // Restore data from backup (now user-agnostic)
      const restoredData = await SecureStorage.restoreFromPortableBackup(
        selectedBackupContent
      );

      if (!restoredData || !restoredData.cards) {
        Alert.alert("Error", "Invalid backup file or failed to restore data.");
        return;
      }

      // Get current cards to merge or replace
      let currentCards = [];
      try {
        currentCards = await SecureStorage.loadCardsWithPin(
          username,
          validatedPin
        );
      } catch (error) {
        console.log(
          "No existing cards found or decryption failed, proceeding with restore"
        );
        // If we can't load existing cards (e.g., due to PIN change), treat as no existing cards
        currentCards = [];
      }

      // Show import options
      if (currentCards.length === 0) {
        // No existing cards, directly import
        Alert.alert(
          "Import Backup",
          `Found ${restoredData.cards.length} card(s) in backup.\nNo existing cards found. Import all cards?`,
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "Import",
              onPress: () =>
                performReplaceImport(restoredData.cards, validatedPin),
            },
          ]
        );
      } else {
        // Existing cards found, show merge/replace options
        Alert.alert(
          "Import Options",
          `Found ${restoredData.cards.length} card(s) in backup.\nYou have ${currentCards.length} existing card(s).\nHow would you like to import them?`,
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "Merge",
              onPress: () =>
                performMergeImport(
                  currentCards,
                  restoredData.cards,
                  validatedPin
                ),
            },
            {
              text: "Replace All",
              style: "destructive",
              onPress: () =>
                performReplaceImport(restoredData.cards, validatedPin),
            },
          ]
        );
      }
    } catch (error) {
      console.error("Error importing backup:", error);

      let errorMessage = "Failed to import backup. Please try again.";
      if (error.message.includes("Invalid backup file")) {
        errorMessage = "This is not a valid CardApp backup file.";
      } else if (error.message.includes("Unsupported backup version")) {
        errorMessage =
          "This backup was created with an incompatible version of the app.";
      } else if (error.message.includes("legacy backup")) {
        errorMessage =
          "This is a legacy backup that requires the original PIN. Please use a newer backup or contact support.";
      }

      Alert.alert("Import Failed", errorMessage);
    } finally {
      setIsLoading(false);
      setSelectedBackupContent(null);
      setIsImporting(false);
    }
  };

  const performMergeImport = async (
    currentCards,
    backupCards,
    validatedPin
  ) => {
    try {
      // Create a map of existing cards by card number for deduplication
      const existingCardNumbers = new Set(
        currentCards.map((card) => card.cardNumber.replace(/\s/g, ""))
      );

      // Filter out duplicate cards from backup
      const uniqueBackupCards = backupCards.filter((card) => {
        const cleanCardNumber = card.cardNumber.replace(/\s/g, "");
        return !existingCardNumbers.has(cleanCardNumber);
      });

      // Merge cards
      const mergedCards = [...currentCards, ...uniqueBackupCards];

      // Save merged cards
      await SecureStorage.saveCardsWithPin(username, validatedPin, mergedCards);

      Alert.alert(
        "Import Successful",
        `Successfully imported ${uniqueBackupCards.length} new card(s). ${backupCards.length - uniqueBackupCards.length} duplicate(s) were skipped.`
      );
    } catch (error) {
      console.error("Error merging cards:", error);
      Alert.alert("Error", "Failed to merge cards. Please try again.");
    }
  };

  const performReplaceImport = async (backupCards, validatedPin) => {
    try {
      // Replace all cards with backup cards
      await SecureStorage.saveCardsWithPin(username, validatedPin, backupCards);

      Alert.alert(
        "Import Successful",
        `Successfully replaced all cards with ${backupCards.length} card(s) from backup.`
      );
    } catch (error) {
      console.error("Error replacing cards:", error);
      Alert.alert("Error", "Failed to replace cards. Please try again.");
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
            Export Backup
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleImportData}
          className="flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3"
          style={{ width: 285 }}
        >
          <ImportIcon fill="#b6ccd7" />
          <Text
            className="flex-1 text-lg font-poppins ml-2 text-[#b6ccd7]"
            style={{ height: 45, textAlignVertical: "center" }}
          >
            Import Backup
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
          setSelectedBackupContent(null);
          setIsImporting(false);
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
              {isImporting
                ? "Please authenticate to import backup data"
                : "Please authenticate to export your cards data"}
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
                  setSelectedBackupContent(null);
                  setIsImporting(false);
                }}
                disabled={isAuthenticating}
                className="flex-1 bg-[#6c757d] rounded-[15px] py-3"
              >
                <Text className="text-white font-poppins text-center">
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={authenticateForOperation}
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
