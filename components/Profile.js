import {
  Text,
  View,
  Image,
  Pressable,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import React, { useState, useCallback } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import SecureStorage, { BACKUP_PASSWORD_MIN } from "../utils/SecureStorage";
import InvalidModal from "./InvalidModal";
import { SectionLabel, Group, Row } from "./SettingsList";
import { TYPE } from "../constants/typography";

const defaultProfileImage = require("../assets/front.png");
const APP_VERSION = require("../app.json").expo.version;

// Screen palette: same tokens as Home and Add Card
const BG = "#101026";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const ACCENT = "#00c851";
const CTA_INK = "#04210e";
const DANGER = "#e5484d";

const AVATAR = 96;

// Removes every backup copy left in cache: our share temp files and the picker's import copies
const clearCachedBackups = async () => {
  try {
    const names = await FileSystem.readDirectoryAsync(FileSystem.cacheDirectory);
    await Promise.all(
      names
        .filter((name) => name.startsWith("WalletMate_backup_"))
        .map((name) => FileSystem.deleteAsync(FileSystem.cacheDirectory + name, { idempotent: true }))
    );
  } catch (error) {
    // Best effort: the OS clears cache eventually
  }
};

// PBKDF2 blocks the JS thread; yield one frame first so the spinner is visible
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 50));

const passwordInputStyle = {
  ...TYPE.input,
  color: "#ffffff",
  minHeight: 52,
  backgroundColor: SURFACE,
  borderWidth: 1,
  borderColor: HAIRLINE,
};

const Profile = ({ navigation, route }) => {
  const { username, userPin } = route.params || {};
  const [profileImage, setProfileImage] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  // Which backup operation is running ("export" | "import"), so only that row shows progress
  const [working, setWorking] = useState(null);
  const [cardCount, setCardCount] = useState(null);
  const [profileData, setProfileData] = useState({
    username: username,
    profileImage: null,
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [authPin, setAuthPin] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  // Backup password step, after the PIN check: "export" | "import" | null
  const [passwordMode, setPasswordMode] = useState(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState("");
  const [passwordError, setPasswordError] = useState(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [pendingPin, setPendingPin] = useState(null);
  const [biometricInfo, setBiometricInfo] = useState({
    isSupported: false,
    isEnabled: false,
  });
  const [selectedBackupContent, setSelectedBackupContent] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  // Refresh on focus too: Security Settings can toggle biometrics and imports change the card count
  useFocusEffect(
    useCallback(() => {
      loadProfileData();
      loadBiometricInfo();
      loadCardCount();
    }, [username, userPin])
  );

  const loadCardCount = async () => {
    if (!userPin) return;
    try {
      const cards = await SecureStorage.loadCardsWithPin(username, userPin);
      setCardCount(Array.isArray(cards) ? cards.length : 0);
    } catch (error) {
      // Count is informational; leave it hidden if cards can't be read
    }
  };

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
        mediaTypes: ["images"],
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
        mediaTypes: ["images"],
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

  const requireSession = (message) => {
    Alert.alert("Authentication Required", message, [
      {
        text: "OK",
        onPress: () =>
          navigation.reset({
            index: 0,
            routes: [{ name: "Login" }],
          }),
      },
    ]);
  };

  const handleExportData = async () => {
    try {
      // Check if user PIN is available
      if (!userPin) {
        requireSession("Please login again to export your cards data.");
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
        requireSession("Please login again to import backup data.");
        return;
      }

      // Pick backup file
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "*/*"],
        copyToCacheDirectory: false, // no plaintext copy left in cache; File reads content:// directly
      });

      if (result.canceled === true || result.type === "cancel") {
        return;
      }

      // Handle both old and new DocumentPicker API formats
      const selectedFile =
        result.assets && result.assets[0] ? result.assets[0] : result;
      const fileName = selectedFile.name || selectedFile.filename || "";
      const fileUri = selectedFile.uri;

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

      // The new File API reads the picker's content:// URI directly; the legacy reader
      // rejects it, and rejects the picker's cache copy in Expo Go ("isn't readable")
      const fileContent = await new File(fileUri).text();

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

  const handleOpenSecurity = () => {
    if (!userPin) {
      requireSession("Please login again to access security settings.");
      return;
    }
    navigation.navigate("SecuritySettings", {
      username: username,
      userPin: userPin,
    });
  };

  const closeAuthModal = () => {
    setShowAuthModal(false);
    setAuthPin("");
    setSelectedBackupContent(null);
    setIsImporting(false);
    setIsAuthenticating(false);
  };

  // Owner verified: every export and encrypted imports ask for the backup password next
  const afterVerified = async (pin) => {
    if (isImporting && !SecureStorage.isEncryptedBackup(selectedBackupContent)) {
      await performImport(pin);
      return;
    }
    setPendingPin(pin);
    setPasswordMode(isImporting ? "import" : "export");
  };

  const closePasswordModal = () => {
    setPasswordMode(null);
    setBackupPassword("");
    setBackupPasswordConfirm("");
    setPasswordError(null);
    setPendingPin(null);
    setSelectedBackupContent(null);
    setIsImporting(false);
  };

  const confirmBackupPassword = async () => {
    if (passwordMode === "export" && backupPassword !== backupPasswordConfirm) {
      setPasswordError("Passwords don't match.");
      return;
    }
    setPasswordError(null);
    setPasswordBusy(true);
    await nextFrame();
    try {
      if (passwordMode === "export") {
        const pin = pendingPin;
        const password = backupPassword;
        closePasswordModal();
        await performExport(pin, password);
      } else {
        await performImport(pendingPin, backupPassword);
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const authenticateForOperation = async () => {
    setIsAuthenticating(true);

    try {
      // Only validate PIN here; do not auto-trigger biometrics
      if (!authPin || authPin.length < 4 || authPin.length > 6) {
        Alert.alert("Error", "Please enter your 4–6 digit PIN");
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
      await afterVerified(authPin);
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
        await afterVerified(authenticatedPin);
      }
    } catch (error) {
      Alert.alert(
        "Biometric Authentication Failed",
        "Please use your PIN instead."
      );
    } finally {
      setIsAuthenticating(false);
    }
  };

  const performExport = async (validatedPin, password) => {
    try {
      setWorking("export");
      // Get cards data for this user from encrypted storage
      const cards = await SecureStorage.loadCardsWithPin(
        username,
        validatedPin
      );

      if (!cards || cards.length === 0) {
        Alert.alert("No Data", "No cards found to export.");
        return;
      }

      // Create user-agnostic backup data with metadata (no username/PIN dependency)
      const backupData = {
        version: "2.0", // Updated version for user-agnostic backups
        exportDate: new Date().toISOString(),
        cardsCount: cards.length,
        cards: cards,
        appName: "CardApp",
      };

      const portableBackup =
        await SecureStorage.createPortableBackup(backupData, password);

      const timestamp = new Date().toISOString().split("T")[0];
      const filename = `WalletMate_backup_${timestamp}.json`;

      const tempFileUri = FileSystem.cacheDirectory + filename;

      await FileSystem.writeAsStringAsync(tempFileUri, portableBackup, {
        encoding: "utf8",
      });

      await FileSystem.getInfoAsync(tempFileUri);

      const isAvailable = await Sharing.isAvailableAsync();

      if (isAvailable) {
        await Sharing.shareAsync(tempFileUri, {
          mimeType: "application/json",
          dialogTitle: "Save CardApp Backup",
          UTI: "public.json",
        });

        Alert.alert(
          "Backup Ready",
          `Your backup file (${filename}) is ready to save. It's encrypted with your backup password, and you'll need that password to import it.`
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
          `Your backup has been saved as ${filename} in the app's WalletMate_Backups folder. It's encrypted with your backup password, and you'll need that password to import it.`
        );
      }
    } catch (error) {
      console.error("Error creating backup:", error);
      Alert.alert("Export Error", `Failed to create backup: ${error.message}`);
    } finally {
      // Runs on failure too, so no backup copy outlives the export
      await clearCachedBackups();
      setWorking(null);
    }
  };

  const performImport = async (validatedPin, password) => {
    let retryPassword = false;
    try {
      setWorking("import");

      if (!selectedBackupContent) {
        Alert.alert("Error", "No backup file selected.");
        return;
      }

      // Restore data from backup (now user-agnostic)
      let restoredData;
      try {
        restoredData = await SecureStorage.restoreFromPortableBackup(
          selectedBackupContent,
          password
        );
      } catch (error) {
        if (error.message !== "Wrong backup password") throw error;
        // Keep the file and the password sheet open for another try
        retryPassword = true;
        setPasswordError("Wrong backup password. Try again.");
        setBackupPassword("");
        return;
      }
      if (passwordMode) closePasswordModal();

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

      // Older backups are plain text; say so, since anyone holding that file can read the cards
      const plainWarning = restoredData.metadata?.encrypted
        ? ""
        : "\n\nThis backup isn't encrypted. After importing, delete the file and export a new one.";

      // Show import options
      if (currentCards.length === 0) {
        // No existing cards, directly import
        Alert.alert(
          "Import Backup",
          `Found ${restoredData.cards.length} card(s) in backup.\nNo existing cards found. Import all cards?${plainWarning}`,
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
          `Found ${restoredData.cards.length} card(s) in backup.\nYou have ${currentCards.length} existing card(s).\nHow would you like to import them?${plainWarning}`,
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

      if (passwordMode) closePasswordModal();
      Alert.alert("Import Failed", errorMessage);
    } finally {
      setWorking(null);
      if (!retryPassword) {
        setSelectedBackupContent(null);
        setIsImporting(false);
      }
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
      setCardCount(mergedCards.length);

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
      setCardCount(backupCards.length);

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
    setShowLogoutModal(false);
    navigation.reset({
      index: 0,
      routes: [{ name: "Login" }],
    });
  };

  const cardSummary =
    cardCount === null
      ? null
      : cardCount === 0
        ? "No cards saved yet"
        : `${cardCount} ${cardCount === 1 ? "card" : "cards"} saved on this device`;

  const securitySummary = biometricInfo.isEnabled
    ? "PIN · Biometric unlock on"
    : "PIN · Biometric unlock off";

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />

      {/* Top bar: back only; the person's name is this screen's heading */}
      <View className="flex-row items-center px-5 pt-2 pb-1">
        <Pressable
          onPress={() =>
            navigation.navigate("Home", {
              username: username,
              userPin: userPin,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Back to cards"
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
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity */}
        <View className="items-center" style={{ marginTop: 4 }}>
          <Pressable
            onPress={pickImage}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            accessibilityState={{ busy: isLoading }}
            hitSlop={6}
          >
            <View
              style={{
                padding: 3,
                borderRadius: AVATAR,
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.16)",
              }}
            >
              <View
                style={{
                  width: AVATAR,
                  height: AVATAR,
                  borderRadius: AVATAR / 2,
                  overflow: "hidden",
                  backgroundColor: SURFACE,
                }}
              >
                {isLoading ? (
                  <View className="flex-1 items-center justify-center">
                    <ActivityIndicator size="small" color="#ffffff" />
                  </View>
                ) : (
                  <Image
                    source={profileImage ? { uri: profileImage } : defaultProfileImage}
                    style={{ width: AVATAR, height: AVATAR }}
                    resizeMode="cover"
                  />
                )}
              </View>
            </View>
            {/* Camera badge, ringed in the page color so it reads as cut into the avatar */}
            <View
              style={{
                position: "absolute",
                right: 0,
                bottom: 0,
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: ACCENT,
                borderWidth: 3,
                borderColor: BG,
              }}
            >
              <MaterialCommunityIcons name="camera" size={16} color={CTA_INK} />
            </View>
          </Pressable>

          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.4}
            accessibilityRole="header"
            style={{ ...TYPE.title, color: "#ffffff", marginTop: 16 }}
          >
            {username}
          </Text>
          {cardSummary && (
            <Text
              maxFontSizeMultiplier={1.4}
              style={{ ...TYPE.caption, color: MUTED, marginTop: 4 }}
            >
              {cardSummary}
            </Text>
          )}
        </View>

        <View style={{ marginTop: 36 }}>
          <SectionLabel>Backup</SectionLabel>
          <Group>
            <Row
              icon="tray-arrow-up"
              title="Export backup"
              subtitle="Save a copy of your cards as a file"
              onPress={handleExportData}
              busy={working === "export"}
            />
            <Row
              icon="tray-arrow-down"
              title="Import backup"
              subtitle="Restore cards from a backup file"
              onPress={handleImportData}
              busy={working === "import"}
            />
          </Group>
        </View>

        <View style={{ marginTop: 28 }}>
          <SectionLabel>Security</SectionLabel>
          <Group>
            <Row
              icon="shield-lock-outline"
              title="Security settings"
              subtitle={securitySummary}
              onPress={handleOpenSecurity}
            />
          </Group>
        </View>

        <View style={{ marginTop: 28 }}>
          <Group>
            <Row
              icon="logout"
              title="Log out"
              onPress={() => setShowLogoutModal(true)}
              danger
            />
          </Group>
        </View>

        <Text
          maxFontSizeMultiplier={1.3}
          style={{ ...TYPE.helper, color: PLACEHOLDER, textAlign: "center", marginTop: 24 }}
        >
          WalletMate {APP_VERSION}
        </Text>
      </ScrollView>

      {/* Confirm it's the owner before backup data leaves or enters the vault */}
      <InvalidModal
        visible={showAuthModal}
        onCancel={closeAuthModal}
        onConfirm={authenticateForOperation}
        title="Confirm it's you"
        description={
          isImporting
            ? "Verify to import this backup into your cards."
            : "Verify to export your cards to a backup file."
        }
        icon="shield-lock-outline"
        cancelText="Cancel"
        confirmText="Verify"
        confirmDisabled={authPin.length < 4}
        busy={isAuthenticating}
      >
        {biometricInfo.isEnabled && (
          <>
            <Pressable
              onPress={tryBiometricAuth}
              disabled={isAuthenticating}
              accessibilityRole="button"
              android_ripple={{ color: "rgba(255,255,255,0.12)" }}
              style={{
                height: 50,
                borderRadius: 25,
                overflow: "hidden",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                backgroundColor: SURFACE,
                borderWidth: 1,
                borderColor: HAIRLINE,
              }}
            >
              <MaterialCommunityIcons name="fingerprint" size={20} color={ACCENT} />
              <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, color: "#ffffff" }}>
                Use biometrics
              </Text>
            </Pressable>
            <View className="flex-row items-center" style={{ gap: 12, marginVertical: 16 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: HAIRLINE }} />
              <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.caption, color: MUTED }}>
                or enter your PIN
              </Text>
              <View style={{ flex: 1, height: 1, backgroundColor: HAIRLINE }} />
            </View>
          </>
        )}
        <TextInput
          value={authPin}
          onChangeText={(text) => setAuthPin(text.replace(/\D/g, ""))}
          placeholder="••••"
          placeholderTextColor={PLACEHOLDER}
          accessibilityLabel="PIN"
          secureTextEntry
          autoFocus={!biometricInfo.isEnabled}
          keyboardType="number-pad"
          maxLength={6}
          cursorColor={ACCENT}
          onSubmitEditing={() => authPin.length >= 4 && authenticateForOperation()}
          className="rounded-[14px] px-4"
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
      </InvalidModal>

      {/* Backup password: encrypts the exported file, and unlocks an encrypted one on import */}
      <InvalidModal
        visible={!!passwordMode}
        onCancel={closePasswordModal}
        onConfirm={confirmBackupPassword}
        title={passwordMode === "export" ? "Set a backup password" : "Enter backup password"}
        description={
          passwordMode === "export"
            ? `At least ${BACKUP_PASSWORD_MIN} characters. You'll need it to import this backup, and it can't be recovered.`
            : "Enter the password this backup was exported with."
        }
        icon="file-lock-outline"
        cancelText="Cancel"
        confirmText={passwordMode === "export" ? "Export" : "Unlock"}
        confirmDisabled={
          passwordMode === "export"
            ? backupPassword.length < BACKUP_PASSWORD_MIN || !backupPasswordConfirm
            : !backupPassword
        }
        busy={passwordBusy}
      >
        <View style={{ gap: 12 }}>
          <TextInput
            value={backupPassword}
            onChangeText={(text) => {
              setBackupPassword(text);
              setPasswordError(null);
            }}
            placeholder="Backup password"
            placeholderTextColor={PLACEHOLDER}
            accessibilityLabel="Backup password"
            secureTextEntry
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={passwordMode === "export" ? "new-password" : "password"}
            cursorColor={ACCENT}
            className="rounded-[14px] px-4"
            style={passwordInputStyle}
          />
          {passwordMode === "export" ? (
            <TextInput
              value={backupPasswordConfirm}
              onChangeText={(text) => {
                setBackupPasswordConfirm(text);
                setPasswordError(null);
              }}
              placeholder="Confirm password"
              placeholderTextColor={PLACEHOLDER}
              accessibilityLabel="Confirm backup password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              cursorColor={ACCENT}
              className="rounded-[14px] px-4"
              style={passwordInputStyle}
            />
          ) : null}
          {passwordError ? (
            <Text
              maxFontSizeMultiplier={1.3}
              accessibilityLiveRegion="polite"
              style={{ ...TYPE.caption, color: DANGER }}
            >
              {passwordError}
            </Text>
          ) : null}
        </View>
      </InvalidModal>

      <InvalidModal
        visible={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
        title="Log out?"
        description="You'll return to the login screen. Your cards stay saved on this device."
        icon="logout"
        confirmIcon="logout"
        cancelText="Cancel"
        confirmText="Log out"
        destructive
      />
    </SafeAreaView>
  );
};

export default Profile;
