import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Image,
  Alert,
  useWindowDimensions,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import SecureStorage from "../utils/SecureStorage";
import { UserIcon, LockIcon, CheckIcon, BiometricIcon } from "../constants";


const LoginScreen = ({ navigation }) => {
  const [username, setUsername] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [isExistingUser, setIsExistingUser] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [accountAlreadyExists, setAccountAlreadyExists] = useState(false);
  const [biometricUsername, setBiometricUsername] = useState(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const { width: screenWidth } = useWindowDimensions();

  // Username lock: lock whenever an existing account is detected (with or without biometrics)
  const isUsernameLocked = isExistingUser;

  useEffect(() => {
    const checkExistingSetup = async () => {
      try {
        const accountExists = await SecureStorage.hasAccountBeenCreated();
        setAccountAlreadyExists(accountExists);

        const savedBiometricUsername =
          await SecureStorage.getBiometricUsername();
        if (savedBiometricUsername) {
          setBiometricUsername(savedBiometricUsername);
          setUsername(savedBiometricUsername);
          setIsExistingUser(true);

          const biometricEnabled = await SecureStorage.isBiometricEnabled(
            savedBiometricUsername
          );

          if (biometricEnabled) {
            const setupCheck = await SecureStorage.checkAndRepairBiometricSetup(
              savedBiometricUsername
            );
            if (setupCheck.needsRepair) {
              console.warn("Biometric setup needs repair:", setupCheck.reason);
              setBiometricEnabled(false);
            } else {
              setBiometricEnabled(true);
            }
          } else {
            setBiometricEnabled(false);
          }
        } else {
          // No biometric username stored. If an account exists, this is an existing user login.
          if (accountExists) {
            setIsExistingUser(true);
            setBiometricEnabled(false);
            // Prefill username if we have a stored primary username
            const primaryUsername = await SecureStorage.getPrimaryUsername();
            if (primaryUsername) {
              setUsername(primaryUsername);
            }
          } else {
            setIsExistingUser(false);
            setBiometricEnabled(false);
          }
        }

        // Also track device support so we can show disabled notice appropriately
        try {
          const support = await SecureStorage.isBiometricSupported();
          setBiometricSupported(!!support?.isSupported);
        } catch (e) {
          setBiometricSupported(false);
        }
      } catch (error) {
        console.error("Error checking existing setup:", error);
      }
    };

    checkExistingSetup();

    // Add focus listener to refresh state when returning to login screen
    const unsubscribe = navigation.addListener("focus", () => {
      checkExistingSetup();
    });

    return unsubscribe;
  }, [navigation]);

  const handleBiometricLogin = async () => {
    if (!biometricUsername) {
      Alert.alert("Error", "No biometric username found");
      return;
    }

    setIsLoading(true);
    try {
      const stillEnabled =
        await SecureStorage.isBiometricEnabled(biometricUsername);
      if (!stillEnabled) {
        Alert.alert(
          "Biometric Disabled",
          "Biometric login is turned off. Please use your PIN to login."
        );
        return;
      }

      const pin =
        await SecureStorage.authenticateWithBiometrics(biometricUsername);
      navigation.replace("Home", {
        username: biometricUsername,
        userPin: pin,
      });
    } catch (error) {
      let errorMessage = "Please use your PIN to login";

      if (error.message.includes("Could not retrieve authentication data")) {
        errorMessage =
          "Biometric data not found. Please re-enable biometric authentication in Security Settings or use your PIN to login.";
      } else if (error.message.includes("Biometric authentication failed")) {
        errorMessage =
          "Biometric authentication was cancelled or failed. Please try again or use your PIN.";
      } else if (error.message.includes("not available")) {
        errorMessage =
          "Biometric authentication is not available on this device. Please use your PIN to login.";
      }

      Alert.alert("Biometric Authentication Failed", errorMessage, [
        { text: "OK" },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleUsernameChange = async (text) => {
    setUsername(text);
    if (text.length > 0) {
      try {
        const userExists = await SecureStorage.userExists(text);
        setIsExistingUser(userExists || accountAlreadyExists);

        // Do not show intrusive alert or clear username here to avoid UX issues
        if (userExists) {
          setConfirmPin("");
        }
      } catch (error) {
        console.error("Error checking user existence:", error);
      }
    } else {
      setIsExistingUser(false);
    }
  };

  const showError = (message) => {
    Alert.alert("Error", message);
  };

  const navigateToHome = (username, pin) => {
    navigation.replace("Home", { username: username, userPin: pin });
  };

  const handleLogin = async () => {
    if (!username.trim()) {
      showError("Please enter a username");
      return;
    }

    if (!loginPin) {
      showError("Please enter your PIN");
      return;
    }

    if (!isExistingUser && loginPin !== confirmPin) {
      showError("PINs don't match");
      return;
    }

    if (loginPin.length < 4) {
      showError("PIN must be at least 4 digits");
      return;
    }

    setIsLoading(true);

    try {
      if (isExistingUser) {
        const isValidPin = await SecureStorage.validateUserPin(
          username,
          loginPin
        );

        if (isValidPin === null) {
          showError("User not found. Please check your username.");
          setIsLoading(false);
          return;
        }

        if (!isValidPin) {
          showError("Invalid PIN. Please try again.");
          setIsLoading(false);
          return;
        }

        navigateToHome(username, loginPin);
        // Remember primary username for non-biometric flow
        await SecureStorage.setPrimaryUsername(username);
      } else {
        if (accountAlreadyExists) {
          // If an account already exists, treat as existing-user login instead of blocking
          const isValidPin = await SecureStorage.validateUserPin(
            username,
            loginPin
          );
          if (isValidPin) {
            await SecureStorage.setPrimaryUsername(username);
            navigateToHome(username, loginPin);
          } else {
            Alert.alert(
              "Account Exists",
              "An account already exists on this device. Please enter the correct username and PIN.",
              [{ text: "OK" }]
            );
          }
          setIsLoading(false);
          return;
        }

        const success = await SecureStorage.storeUserPin(username, loginPin);

        if (!success) {
          showError("Failed to create account. Please try again.");
          setIsLoading(false);
          return;
        }

        await SecureStorage.markAccountCreated();
        await SecureStorage.setPrimaryUsername(username);

        const biometricSupport = await SecureStorage.isBiometricSupported();

        if (biometricSupport.isSupported) {
          Alert.alert(
            "Enable Biometric Login",
            "Would you like to enable biometric authentication for quick and secure access to your cards?",
            [
              {
                text: "Not Now",
                style: "cancel",
                onPress: () => navigateToHome(username, loginPin),
              },
              {
                text: "Enable",
                onPress: async () => {
                  try {
                    const permissionResult =
                      await SecureStorage.requestBiometricPermission();

                    if (permissionResult.granted) {
                      const enableResult =
                        await SecureStorage.enableBiometricAuth(
                          username,
                          loginPin
                        );

                      if (enableResult) {
                        Alert.alert(
                          "Success",
                          "Biometric authentication has been enabled! You can now use your biometric to login.",
                          [
                            {
                              text: "OK",
                              onPress: () => navigateToHome(username, loginPin),
                            },
                          ]
                        );
                      } else {
                        Alert.alert(
                          "Setup Failed",
                          "Could not enable biometric authentication. You can enable it later in security settings.",
                          [
                            {
                              text: "OK",
                              onPress: () => navigateToHome(username, loginPin),
                            },
                          ]
                        );
                      }
                    } else {
                      Alert.alert(
                        "Biometric Setup Skipped",
                        permissionResult.reason,
                        [
                          {
                            text: "OK",
                            onPress: () => navigateToHome(username, loginPin),
                          },
                        ]
                      );
                    }
                  } catch (error) {
                    console.error("Error setting up biometrics:", error);
                    Alert.alert(
                      "Setup Error",
                      "Could not set up biometric authentication. You can enable it later in security settings.",
                      [
                        {
                          text: "OK",
                          onPress: () => navigateToHome(username, loginPin),
                        },
                      ]
                    );
                  }
                },
              },
            ]
          );
        } else {
          navigateToHome(username, loginPin);
        }
      }
    } catch (error) {
      showError("An error occurred during login. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1">
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, alignItems: "center", paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo */}
          <Image
            source={require("../assets/front.png")}
            resizeMode="contain"
            style={{
              width: screenWidth * 0.9,
              height: screenWidth * 0.9,
              marginTop: 24,
              borderRadius: 50,
              overflow: "hidden",
            }}
          />

          {/* Greeting */}
          <Text className="text-white text-[18px] font-poppins-bold mt-4 mb-2">
            {isExistingUser ? "Welcome back!" : "Create account to continue"}
          </Text>

          {/* Biometric button */}
          {biometricEnabled && biometricUsername && (
            <TouchableOpacity
              onPress={handleBiometricLogin}
              disabled={isLoading}
              className="rounded-full p-4 mt-2 mb-2 items-center justify-center"
              style={{
                backgroundColor: isLoading ? "#666" : "#00c851",
                shadowColor: "#00c851",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
                elevation: 8,
              }}
            >
              <BiometricIcon />
            </TouchableOpacity>
          )}

          {biometricEnabled && biometricUsername && (
            <Text className="text-white text-sm font-poppins mb-2 opacity-60">
              or use PIN
            </Text>
          )}

          {/* Biometric disabled notice */}
          {!biometricEnabled && biometricSupported && isExistingUser && (
            <View className="items-center mb-2">
              <BiometricIcon fill="#e74c3c" />
              <Text className="text-[#e74c3c] text-sm font-poppins mt-1">
                Biometric disabled by User
              </Text>
            </View>
          )}

          {/* Divider */}
          <View className="w-[281px] h-[5px] bg-white rounded-full my-4" />

          {/* Form card */}
          <BlurView
            intensity={30}
            tint="dark"
            className="rounded-2xl px-8 py-4 mx-6 flex flex-col justify-center items-center"
            style={{
              backgroundColor: "rgba(10, 25, 50, 0.4)",
              borderWidth: 1,
              borderColor: "rgba(70, 130, 180, 0.25)",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.25,
              shadowRadius: 30,
              elevation: 12,
              overflow: "hidden",
            }}
          >
            {/* Username */}
            <View
              className={`flex-row items-center rounded-[15px] mb-3 px-3 ${
                isUsernameLocked
                  ? "bg-[#4a4a4a] border border-[#5a5a5a]"
                  : "bg-[#3b3b3b]"
              } ${focusedField === "username" && !isUsernameLocked ? "border-2 border-white" : ""}`}
              style={{ width: 285 }}
            >
              <View className="w-7 h-7 rounded-full items-center justify-center mr-2">
                <UserIcon stroke={isUsernameLocked ? "#9ca3af" : "#b6ccd7"} />
              </View>
              <TextInput
                placeholder="Username"
                placeholderTextColor="#b6ccd7"
                value={username}
                onChangeText={isUsernameLocked ? undefined : handleUsernameChange}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isUsernameLocked}
                selectTextOnFocus={!isUsernameLocked}
                className="flex-1 text-lg font-poppins ml-2"
                onFocus={() => !isUsernameLocked && setFocusedField("username")}
                onBlur={() => setFocusedField(null)}
                style={{
                  height: 45,
                  color: isUsernameLocked ? "#9ca3af" : "white",
                  textAlignVertical: "center",
                  includeFontPadding: false,
                  paddingTop: 0,
                  paddingBottom: 0,
                  opacity: isUsernameLocked ? 0.8 : 1,
                }}
              />
            </View>

            {/* PIN */}
            <View
              className={`flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-3 px-3 ${
                focusedField === "loginPin" ? "border-2 border-white" : ""
              }`}
              style={{ width: 285 }}
            >
              <View className="w-7 h-7 rounded-full items-center justify-center mr-2">
                <LockIcon stroke="#b6ccd7" />
              </View>
              <TextInput
                placeholder={
                  isExistingUser ? "Enter your PIN" : "Create PIN (4-6 digits)"
                }
                placeholderTextColor="#b6ccd7"
                value={loginPin}
                onChangeText={setLoginPin}
                secureTextEntry
                keyboardType="numeric"
                maxLength={6}
                className="flex-1 text-lg font-poppins ml-2"
                onFocus={() => setFocusedField("loginPin")}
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

            {/* Confirm PIN (new account only) */}
            {!isExistingUser && (
              <View
                className={`flex-row items-center bg-[#3b3b3b] rounded-[15px] mb-4 px-3 ${
                  focusedField === "confirmPin" ? "border-2 border-white" : ""
                }`}
                style={{ width: 285 }}
              >
                <View className="w-7 h-7 rounded-full items-center justify-center mr-2">
                  <CheckIcon stroke="#b6ccd7" />
                </View>
                <TextInput
                  placeholder="Confirm PIN"
                  placeholderTextColor="#b6ccd7"
                  value={confirmPin}
                  onChangeText={setConfirmPin}
                  secureTextEntry
                  keyboardType="numeric"
                  maxLength={6}
                  className="flex-1 text-lg font-poppins ml-2"
                  onFocus={() => setFocusedField("confirmPin")}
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
            )}

            {/* Encryption notice (new account only) */}
            {!isExistingUser && (
              <BlurView
                intensity={10}
                tint="dark"
                className="rounded-2xl px-4 py-3 mb-4"
                style={{
                  backgroundColor: "rgba(30, 80, 160, 0.2)",
                  borderWidth: 1,
                  borderColor: "rgba(100, 180, 255, 0.3)",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.2,
                  shadowRadius: 20,
                  elevation: 10,
                  overflow: "hidden",
                }}
              >
                <Text className="text-center text-white text-sm font-poppins">
                  🔒 Your card data will be encrypted with this PIN.{"\n"}
                  Remember it safely - there's no way to recover it!
                </Text>
              </BlurView>
            )}

            {/* Submit button */}
            <TouchableOpacity
              onPress={handleLogin}
              disabled={isLoading}
              className={`${isLoading ? "bg-gray-600" : "bg-[#00c851]"} rounded-full py-3`}
            >
              <Text className="text-lg text-white text-center font-poppins-bold w-[200px]">
                {isLoading
                  ? "PLEASE WAIT..."
                  : isExistingUser
                    ? "LOGIN"
                    : "CREATE ACCOUNT"}
              </Text>
            </TouchableOpacity>
          </BlurView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;
