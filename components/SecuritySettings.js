import React, { useState, useEffect } from "react";
import {
  SafeAreaView,
  StatusBar,
  Text,
  View,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
} from "react-native";
import { BlurView } from "expo-blur";

import SecureStorage from "../utils/SecureStorage";
import {
  LockIcon2,
  ShieldIcon,
  TrashIcon,
  InfoIcon,
  BiometricIcon2,
} from "../constants";

const SecuritySettings = ({ route, navigation }) => {
  const { username, userPin } = route.params || {};
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [showChangePinForm, setShowChangePinForm] = useState(false);
  const [securityInfo, setSecurityInfo] = useState({});
  const [isKeychainSupported, setIsKeychainSupported] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [biometricInfo, setBiometricInfo] = useState({
    isSupported: false,
    isEnabled: false,
    supportedTypes: [],
  });
  const [showPinModal, setShowPinModal] = useState(false);
  const [confirmationPin, setConfirmationPin] = useState("");

  useEffect(() => {
    loadSecurityInfo();
  }, [username]);

  const loadSecurityInfo = async () => {
    try {
      const keychainSupported = await SecureStorage.isKeychainAvailable();
      const lastAccess = await SecureStorage.getLastAccessTime(username);
      const biometricSupport = await SecureStorage.isBiometricSupported();
      const biometricEnabled = await SecureStorage.isBiometricEnabled(username);

      setIsKeychainSupported(keychainSupported);
      setBiometricInfo({
        isSupported: biometricSupport.isSupported,
        isEnabled: biometricEnabled,
        supportedTypes: biometricSupport.supportedTypes,
        hasHardware: biometricSupport.hasHardware,
        isEnrolled: biometricSupport.isEnrolled,
      });

      setSecurityInfo({
        keychainSupported,
        lastAccess,
        encryptionLevel: keychainSupported
          ? "Hardware-backed"
          : "Software-based",
      });
    } catch (error) {
      // Error loading security info
    }
  };

  const handleChangePIN = async () => {
    if (!currentPin || !newPin || !confirmNewPin) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    if (currentPin !== userPin) {
      Alert.alert("Error", "Current PIN is incorrect");
      return;
    }

    if (newPin !== confirmNewPin) {
      Alert.alert("Error", "New PIN confirmation doesn't match");
      return;
    }

    if (newPin.length < 4) {
      Alert.alert("Error", "PIN must be at least 4 digits");
      return;
    }

    if (newPin === currentPin) {
      Alert.alert("Error", "New PIN must be different from current PIN");
      return;
    }

    setIsLoading(true);

    try {
      // Use the dedicated PIN change method that handles all edge cases
      await SecureStorage.changeUserPin(username, currentPin, newPin);

      Alert.alert(
        "Success",
        "PIN changed successfully! Please remember your new PIN.",
        [
          {
            text: "OK",
            onPress: () => {
              navigation.navigate("Home", { username, userPin: newPin });
            },
          },
        ]
      );

      // Clear form
      setCurrentPin("");
      setNewPin("");
      setConfirmNewPin("");
      setShowChangePinForm(false);
    } catch (error) {
      Alert.alert("Error", "Failed to change PIN. Please try again.");
    }

    setIsLoading(false);
  };

  const handleClearAllData = () => {
    Alert.alert(
      "⚠️ Warning",
      "This will permanently delete ALL your card data and account information. This action cannot be undone!\n\nAre you absolutely sure?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Everything",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Final Confirmation",
              "Last chance! This will delete everything. Type your current PIN to confirm.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "I'm Sure",
                  style: "destructive",
                  onPress: showPinConfirmationForDelete,
                },
              ]
            );
          },
        },
      ]
    );
  };

  const showPinConfirmationForDelete = () => {
    setConfirmationPin("");
    setShowPinModal(true);
  };

  const handlePinConfirmation = async () => {
    if (confirmationPin === userPin) {
      setShowPinModal(false);
      setConfirmationPin("");
      await performDataDeletion();
    } else {
      Alert.alert("Error", "Incorrect PIN. Deletion cancelled.");
      setConfirmationPin("");
    }
  };

  const performDataDeletion = async () => {
    setIsLoading(true);
    try {
      // Clear all user data (this now handles everything including biometric, profile, etc.)
      const success = await SecureStorage.clearUserData(username);

      if (success) {
        Alert.alert(
          "Data Deleted",
          "All your data has been permanently deleted. The app will restart fresh.",
          [
            {
              text: "OK",
              onPress: () => {
                // Navigate to Login and reset navigation stack
                navigation.reset({
                  index: 0,
                  routes: [{ name: "Login" }],
                });
              },
            },
          ]
        );
      } else {
        throw new Error("Failed to clear user data");
      }
    } catch (error) {
      Alert.alert(
        "Error",
        `Failed to delete data: ${error.message}. Please try again.`
      );
    }
    setIsLoading(false);
  };

  const handleViewDataIntegrity = async () => {
    try {
      const isValid = await SecureStorage.verifyDataIntegrity(username);
      Alert.alert(
        "Data Integrity Check",
        isValid
          ? "✅ Your data integrity is intact. All cards are properly encrypted and accessible."
          : "⚠️ Data integrity issue detected. Some data may be corrupted or inaccessible.",
        [{ text: "OK" }]
      );
    } catch (error) {
      Alert.alert("Error", "Failed to check data integrity.");
    }
  };

  const handleToggleBiometric = async () => {
    if (biometricInfo.isEnabled) {
      // Disable biometric
      Alert.alert(
        "Disable Biometric Authentication",
        "Are you sure you want to disable biometric authentication? You'll need to use your PIN to login.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Disable",
            style: "destructive",
            onPress: async () => {
              setIsLoading(true);
              try {
                const success =
                  await SecureStorage.disableBiometricAuth(username);
                if (success) {
                  setBiometricInfo((prev) => ({ ...prev, isEnabled: false }));
                  Alert.alert(
                    "Success",
                    "Biometric authentication has been disabled."
                  );
                } else {
                  Alert.alert(
                    "Error",
                    "Failed to disable biometric authentication."
                  );
                }
              } catch (error) {
                Alert.alert(
                  "Error",
                  "Failed to disable biometric authentication."
                );
              }
              setIsLoading(false);
            },
          },
        ]
      );
    } else {
      // Enable biometric
      if (!biometricInfo.isSupported) {
        Alert.alert(
          "Biometric Not Available",
          !biometricInfo.hasHardware
            ? "This device doesn't support biometric authentication."
            : "No biometrics are enrolled on this device. Please set up biometrics in your device settings first."
        );
        return;
      }

      setIsLoading(true);
      try {
        const permissionResult =
          await SecureStorage.requestBiometricPermission();

        if (permissionResult.granted) {
          const success = await SecureStorage.enableBiometricAuth(
            username,
            userPin
          );

          if (success) {
            setBiometricInfo((prev) => ({ ...prev, isEnabled: true }));
            Alert.alert(
              "Success",
              "Biometric authentication has been enabled! You can now use your biometric to login."
            );
          } else {
            Alert.alert("Error", "Failed to enable biometric authentication.");
          }
        } else {
          Alert.alert("Biometric Setup Cancelled", permissionResult.reason);
        }
      } catch (error) {
        Alert.alert("Error", "Failed to enable biometric authentication.");
      }
      setIsLoading(false);
    }
  };

  if (!username || !userPin) {
    return (
      <SafeAreaView className="flex-1">
        <StatusBar barStyle="light-content" />
        <View className="flex-1 items-center justify-center">
          <Text className="text-white text-lg font-poppins">
            Authentication required. Please login again.
          </Text>
          <TouchableOpacity
            className="bg-[#00c851] rounded-full py-3 px-6 mt-4"
            onPress={() => navigation.navigate("Login")}
          >
            <Text className="text-white font-poppins-bold">Go to Login</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 mt-4">
      <StatusBar barStyle="light-content" />
      <ScrollView className="flex-1 px-4">
        {/* Header */}
        <View className="items-center mt-8 mb-6">
          <ShieldIcon stroke="#00c851" width={50} height={50} />
          <Text className="text-white text-2xl font-poppins-bold mt-4">
            Security Settings
          </Text>
          <Text className="text-[#b6ccd7] text-sm font-poppins mt-2">
            Manage your account security
          </Text>
        </View>

        {/* Security Information Card */}
        <BlurView
          intensity={10}
          tint="dark"
          className="rounded-2xl px-6 py-4 mb-4"
          style={{
            backgroundColor: "rgba(10, 25, 50, 0.4)",
            borderWidth: 1,
            borderColor: "rgba(70, 130, 180, 0.25)",
          }}
        >
          <View className="flex-row items-center mb-3">
            <InfoIcon stroke="#3498db" />
            <Text className="text-white text-lg font-poppins-bold ml-3">
              Security Status
            </Text>
          </View>

          <View className="space-y-2">
            <View className="flex-row justify-between">
              <Text className="text-[#b6ccd7] font-poppins">Username:</Text>
              <Text className="text-white font-poppins">{username}</Text>
            </View>

            <View className="flex-row justify-between">
              <Text className="text-[#b6ccd7] font-poppins">Encryption:</Text>
              <Text className="text-[#00c851] font-poppins">
                {securityInfo.encryptionLevel}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <Text className="text-[#b6ccd7] font-poppins">Keychain:</Text>
              <Text
                className={`font-poppins ${isKeychainSupported ? "text-[#00c851]" : "text-[#f39c12]"}`}
              >
                {isKeychainSupported ? "Supported" : "Not Available"}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <Text className="text-[#b6ccd7] font-poppins">Biometric:</Text>
              <Text
                className={`font-poppins ${
                  biometricInfo.isEnabled
                    ? "text-[#00c851]"
                    : biometricInfo.isSupported
                      ? "text-[#f39c12]"
                      : "text-[#e74c3c]"
                }`}
              >
                {biometricInfo.isEnabled
                  ? "Enabled"
                  : biometricInfo.isSupported
                    ? "Available"
                    : "Not Available"}
              </Text>
            </View>

            {securityInfo.lastAccess && (
              <View className="flex-row justify-between">
                <Text className="text-[#b6ccd7] font-poppins">
                  Last Access:
                </Text>
                <Text className="text-white font-poppins">
                  {securityInfo.lastAccess.toLocaleDateString()}
                </Text>
              </View>
            )}
          </View>
        </BlurView>

        {/* Change PIN Section */}
        <BlurView
          intensity={10}
          tint="dark"
          className="rounded-2xl px-6 py-4 mb-4"
          style={{
            backgroundColor: "rgba(10, 25, 50, 0.4)",
            borderWidth: 1,
            borderColor: "rgba(70, 130, 180, 0.25)",
          }}
        >
          <TouchableOpacity
            className="flex-row items-center justify-between"
            onPress={() => setShowChangePinForm(!showChangePinForm)}
          >
            <View className="flex-row items-center">
              <LockIcon2 stroke="#b6ccd7" />
              <Text className="text-white text-lg font-poppins-bold ml-3">
                Change PIN
              </Text>
            </View>
            <Text className="text-[#b6ccd7] text-2xl">
              {showChangePinForm ? "−" : "+"}
            </Text>
          </TouchableOpacity>

          {showChangePinForm && (
            <View className="mt-4 space-y-3 gap-2">
              <TextInput
                placeholder="Current PIN"
                placeholderTextColor="#b6ccd7"
                value={currentPin}
                onChangeText={setCurrentPin}
                secureTextEntry
                keyboardType="numeric"
                maxLength={6}
                className="bg-[#3b3b3b] rounded-lg px-4 py-3 text-white font-poppins"
              />

              <TextInput
                placeholder="New PIN (4-6 digits)"
                placeholderTextColor="#b6ccd7"
                value={newPin}
                onChangeText={setNewPin}
                secureTextEntry
                keyboardType="numeric"
                maxLength={6}
                className="bg-[#3b3b3b] rounded-lg px-4 py-3 text-white font-poppins"
              />

              <TextInput
                placeholder="Confirm New PIN"
                placeholderTextColor="#b6ccd7"
                value={confirmNewPin}
                onChangeText={setConfirmNewPin}
                secureTextEntry
                keyboardType="numeric"
                maxLength={6}
                className="bg-[#3b3b3b] rounded-lg px-4 py-3 text-white font-poppins"
              />

              <TouchableOpacity
                onPress={handleChangePIN}
                disabled={isLoading}
                className={`${isLoading ? "bg-gray-600" : "bg-[#00c851]"} rounded-lg py-3 mt-2`}
              >
                <Text className="text-white text-center font-poppins-bold">
                  {isLoading ? "Changing..." : "Change PIN"}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </BlurView>

        {/* Biometric Authentication Section */}
        <BlurView
          intensity={10}
          tint="dark"
          className="rounded-2xl px-6 py-4 mb-4"
          style={{
            backgroundColor: "rgba(10, 25, 50, 0.4)",
            borderWidth: 1,
            borderColor: "rgba(70, 130, 180, 0.25)",
          }}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center">
              <BiometricIcon2 
                stroke={biometricInfo.isEnabled ? "#00c851" : "#b6ccd7"}
              />
              <View className="ml-3">
                <Text className="text-white text-lg font-poppins-bold">
                  Biometric Authentication
                </Text>
                <Text className="text-[#b6ccd7] text-sm font-poppins">
                  {biometricInfo.isEnabled
                    ? "Quick and secure login enabled"
                    : biometricInfo.isSupported
                      ? "Enable for quick login"
                      : "Not available on this device"}
                </Text>
              </View>
            </View>

            {biometricInfo.isSupported && (
              <TouchableOpacity
                onPress={handleToggleBiometric}
                disabled={isLoading}
                className={`${
                  biometricInfo.isEnabled ? "bg-[#e74c3c]" : "bg-[#00c851]"
                } rounded-lg px-4 ml-2 py-2 ${isLoading ? "opacity-50" : ""}`}
              >
                <Text className="text-white font-poppins-bold text-sm">
                  {isLoading
                    ? "..."
                    : biometricInfo.isEnabled
                      ? "Disable"
                      : "Enable"}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {biometricInfo.supportedTypes.length > 0 && (
            <View className="mt-3 pt-3 border-t border-[#304c71]">
              <Text className="text-[#b6ccd7] text-sm font-poppins mb-1">
                Supported authentication types:
              </Text>
              <Text className="text-white text-sm font-poppins">
                {biometricInfo.supportedTypes
                  .map((type) => {
                    switch (type) {
                      case 1:
                        return "Fingerprint";
                      case 2:
                        return "Face Recognition";
                      case 3:
                        return "Iris";
                      default:
                        return "Biometric";
                    }
                  })
                  .join(", ")}
              </Text>
            </View>
          )}
        </BlurView>

        {/* Data Integrity Check */}
        <TouchableOpacity onPress={handleViewDataIntegrity} className="mb-4">
          <BlurView
            intensity={10}
            tint="dark"
            className="rounded-2xl px-6 py-4"
            style={{
              backgroundColor: "rgba(10, 25, 50, 0.4)",
              borderWidth: 1,
              borderColor: "rgba(70, 130, 180, 0.25)",
            }}
          >
            <View className="flex-row items-center">
              <ShieldIcon stroke="#3498db" />
              <View className="ml-3">
                <Text className="text-white text-lg font-poppins-bold">
                  Check Data Integrity
                </Text>
                <Text className="text-[#b6ccd7] text-sm font-poppins">
                  Verify your encrypted data is intact
                </Text>
              </View>
            </View>
          </BlurView>
        </TouchableOpacity>

        {/* Danger Zone */}
        <BlurView
          intensity={10}
          tint="dark"
          className="rounded-2xl px-6 py-4 mb-8"
          style={{
            backgroundColor: "rgba(50, 10, 10, 0.4)",
            borderWidth: 1,
            borderColor: "rgba(220, 70, 70, 0.25)",
          }}
        >
          <View className="flex-row items-center mb-3">
            <TrashIcon stroke="#e74c3c" />
            <Text className="text-[#e74c3c] text-lg font-poppins-bold ml-3">
              Danger Zone
            </Text>
          </View>

          <Text className="text-[#b6ccd7] text-sm font-poppins mb-4">
            Permanently delete all your card data and account information. This
            action cannot be undone.
          </Text>

          <TouchableOpacity
            onPress={handleClearAllData}
            disabled={isLoading}
            className={`${isLoading ? "bg-gray-600" : "bg-[#e74c3c]"} rounded-lg py-3`}
          >
            <Text className="text-white text-center font-poppins-bold">
              {isLoading ? "Processing..." : "Delete All Data"}
            </Text>
          </TouchableOpacity>
        </BlurView>

        {/* Back Button */}
      </ScrollView>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        className="bg-[#304c71] rounded-lg py-3  justify-center items-center mb-14"
      >
        <Text className="text-white text-center justify-center items-center font-poppins-bold">
          Back to Profile
        </Text>
      </TouchableOpacity>

      {/* PIN Confirmation Modal */}
      {showPinModal && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.7)",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
          }}
        >
          <BlurView
            intensity={15}
            tint="dark"
            className="rounded-2xl px-6 py-6 mx-4"
            style={{
              backgroundColor: "rgba(15, 35, 70, 0.8)",
              borderWidth: 1,
              borderColor: "rgba(100, 150, 200, 0.3)",
              minWidth: 300,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.3,
              shadowRadius: 20,
              elevation: 10,
            }}
          >
            <View className="items-center mb-6">
              <View className="bg-[#e74c3c] rounded-full p-3 mb-3">
                <LockIcon2 stroke="#ffffff" width={32} height={32} />
              </View>
              <Text className="text-[#e74c3c] text-xl font-poppins-bold mb-2">
                Confirm Deletion
              </Text>
              <Text className="text-[#b6ccd7] text-center font-poppins leading-5">
                Enter your current PIN to permanently delete all data:
              </Text>
            </View>

            <TextInput
              placeholder="Enter your PIN"
              placeholderTextColor="#8a9ba8"
              value={confirmationPin}
              onChangeText={setConfirmationPin}
              secureTextEntry
              keyboardType="numeric"
              maxLength={6}
              className="bg-[#1e2a40] border border-[#304c71] rounded-lg px-4 py-3 text-white font-poppins text-center text-lg mb-6"
              autoFocus
            />

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  setShowPinModal(false);
                  setConfirmationPin("");
                }}
                className="flex-1 bg-[#304c71] rounded-lg py-3"
              >
                <Text className="text-white text-center font-poppins-bold">
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handlePinConfirmation}
                disabled={confirmationPin.length < 4}
                className={`flex-1 rounded-lg py-3 ${
                  confirmationPin.length < 4 ? "bg-[#555]" : "bg-[#e74c3c]"
                }`}
              >
                <Text className="text-white text-center font-poppins-bold">
                  Delete All
                </Text>
              </TouchableOpacity>
            </View>
          </BlurView>
        </View>
      )}
    </SafeAreaView>
  );
};

export default SecuritySettings;
