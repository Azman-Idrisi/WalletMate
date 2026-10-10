import React, { useState, useEffect } from "react";
import {
  StatusBar,
  Text,
  View,
  Pressable,
  Alert,
  ScrollView,
  TextInput,
  Switch,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import SecureStorage from "../utils/SecureStorage";
import InvalidModal from "./InvalidModal";
import { SectionLabel, Group, Row } from "./SettingsList";
import { TYPE } from "../constants/typography";

// Screen palette: same tokens as Home, Add Card and Profile
const BG = "#101026";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const ACCENT = "#00c851";
const CTA_INK = "#04210e";
const ERROR = "#ff6b6b";
const WARNING = "#f5b74e";

const BIOMETRIC_NAMES = { 1: "Fingerprint", 2: "Face recognition", 3: "Iris" };

const formatDate = (date) => {
  try {
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  } catch (error) {
    return date.toDateString();
  }
};

const BackButton = ({ onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel="Back to profile"
    hitSlop={8}
    className="items-center justify-center rounded-full"
    style={{ width: 44, height: 44, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
  >
    <MaterialCommunityIcons name="chevron-left" size={26} color="#ffffff" />
  </Pressable>
);

// One line of the protection summary: what it is, and whether it's working for you
const StatusLine = ({ icon, label, value, good }) => (
  <View className="flex-row items-center" style={{ gap: 12, minHeight: 28 }}>
    <MaterialCommunityIcons name={icon} size={18} color={MUTED} />
    <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED, flex: 1 }}>
      {label}
    </Text>
    <View className="flex-row items-center" style={{ gap: 6 }}>
      <MaterialCommunityIcons
        name={good ? "check-circle" : "minus-circle-outline"}
        size={15}
        color={good ? ACCENT : WARNING}
      />
      <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.action, color: good ? "#ffffff" : WARNING }}>
        {value}
      </Text>
    </View>
  </View>
);

const PinField = ({ label, value, onChangeText, error, autoFocus, onSubmitEditing, onBlur, inputRef, returnKeyType }) => (
  <View>
    <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.label, color: MUTED, marginBottom: 8 }}>
      {label}
    </Text>
    <TextInput
      ref={inputRef}
      value={value}
      onChangeText={(text) => onChangeText(text.replace(/\D/g, ""))}
      placeholder="••••"
      placeholderTextColor={PLACEHOLDER}
      accessibilityLabel={label}
      secureTextEntry
      autoFocus={autoFocus}
      keyboardType="number-pad"
      maxLength={6}
      cursorColor={ACCENT}
      returnKeyType={returnKeyType}
      onSubmitEditing={onSubmitEditing}
      onBlur={onBlur}
      blurOnSubmit={false}
      // PINs are never offered to password managers, which can also mirror one secure field into another
      autoComplete="off"
      importantForAutofill="no"
      textContentType="none"
      className="rounded-[14px] px-4"
      style={{
        ...TYPE.dataInput,
        letterSpacing: 6,
        color: "#ffffff",
        minHeight: 52,
        backgroundColor: SURFACE,
        borderWidth: 1,
        borderColor: error ? ERROR : HAIRLINE,
      }}
    />
    {error ? (
      <View className="flex-row items-center mt-1.5" style={{ gap: 6 }}>
        <MaterialCommunityIcons name="alert-circle-outline" size={14} color={ERROR} />
        <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.helper, color: ERROR }}>
          {error}
        </Text>
      </View>
    ) : null}
  </View>
);

const SecuritySettings = ({ route, navigation }) => {
  const { username, userPin } = route.params || {};
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [showChangePinForm, setShowChangePinForm] = useState(false);
  const [securityInfo, setSecurityInfo] = useState({});
  const [isKeychainSupported, setIsKeychainSupported] = useState(false);
  // Which action is running ("biometric" | "pin" | "delete"), so only that control shows progress
  const [busy, setBusy] = useState(null);
  const [biometricInfo, setBiometricInfo] = useState({
    isSupported: false,
    isEnabled: false,
    supportedTypes: [],
  });
  const [showDisableBiometric, setShowDisableBiometric] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [confirmationPin, setConfirmationPin] = useState("");
  const newPinRef = React.useRef(null);
  const confirmPinRef = React.useRef(null);
  // "Same as current" waits until the new PIN is finished, not every keystroke
  const [newPinDone, setNewPinDone] = useState(false);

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
        supportedTypes: biometricSupport.supportedTypes || [],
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

    // userPin is the session-trusted PIN validated at login — compare directly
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

    setBusy("pin");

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
    } finally {
      setBusy(null);
    }
  };

  const toggleChangePinForm = () => {
    if (showChangePinForm) {
      setCurrentPin("");
      setNewPin("");
      setConfirmNewPin("");
      setNewPinDone(false);
    }
    setShowChangePinForm(!showChangePinForm);
  };

  // The PIN prompt is the confirmation: deleting needs proof it's the owner, not more taps
  const handleClearAllData = () => {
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
    setBusy("delete");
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
    } finally {
      setBusy(null);
    }
  };

  const disableBiometric = async () => {
    setShowDisableBiometric(false);
    setBusy("biometric");
    try {
      const success = await SecureStorage.disableBiometricAuth(username);
      if (success) {
        setBiometricInfo((prev) => ({ ...prev, isEnabled: false }));
      } else {
        Alert.alert("Error", "Failed to disable biometric authentication.");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to disable biometric authentication.");
    }
    setBusy(null);
  };

  // The switch itself shows the result, so success needs no alert; failures still explain themselves
  const handleToggleBiometric = async () => {
    if (biometricInfo.isEnabled) {
      setShowDisableBiometric(true);
      return;
    }

    if (!biometricInfo.isSupported) {
      Alert.alert(
        "Biometric Not Available",
        !biometricInfo.hasHardware
          ? "This device doesn't support biometric authentication."
          : "No biometrics are enrolled on this device. Please set up biometrics in your device settings first."
      );
      return;
    }

    setBusy("biometric");
    try {
      const permissionResult = await SecureStorage.requestBiometricPermission();

      if (permissionResult.granted) {
        const success = await SecureStorage.enableBiometricAuth(username, userPin);

        if (success) {
          setBiometricInfo((prev) => ({ ...prev, isEnabled: true }));
        } else {
          Alert.alert("Error", "Failed to enable biometric authentication.");
        }
      } else {
        Alert.alert("Biometric Setup Cancelled", permissionResult.reason);
      }
    } catch (error) {
      Alert.alert("Error", "Failed to enable biometric authentication.");
    }
    setBusy(null);
  };

  if (!username || !userPin) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: BG }}>
        <StatusBar barStyle="light-content" />
        <View className="flex-1 items-center justify-center px-8">
          <View
            className="items-center justify-center rounded-full mb-4"
            style={{ width: 56, height: 56, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
          >
            <MaterialCommunityIcons name="lock-outline" size={26} color="#ffffff" />
          </View>
          <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.modalTitle, color: "#ffffff", textAlign: "center" }}>
            Session expired
          </Text>
          <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED, textAlign: "center", marginTop: 6 }}>
            Authentication required. Please login again.
          </Text>
          <Pressable
            onPress={() => navigation.reset({ index: 0, routes: [{ name: "Login" }] })}
            accessibilityRole="button"
            android_ripple={{ color: "rgba(0,0,0,0.12)" }}
            style={{
              marginTop: 24,
              height: 52,
              paddingHorizontal: 28,
              borderRadius: 26,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: ACCENT,
            }}
          >
            <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.button, color: CTA_INK }}>
              Go to Login
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const biometricNames = biometricInfo.supportedTypes
    .map((type) => BIOMETRIC_NAMES[type] || "Biometric")
    .join(", ");
  const hardwareKeys = isKeychainSupported;
  const protectionTitle = biometricInfo.isEnabled
    ? "Protected by PIN and biometrics"
    : "Protected by your PIN";

  const biometricSubtitle = !biometricInfo.isSupported
    ? biometricInfo.hasHardware
      ? "Set up biometrics in device settings first"
      : "Not available on this device"
    : biometricNames || "Unlock with your fingerprint or face";

  // Inline checks only speak once the input is complete enough to judge
  const sameAsCurrent =
    (newPinDone || newPin.length === 6) && currentPin.length >= 4 && newPin === currentPin;
  const mismatch =
    confirmNewPin.length >= newPin.length && confirmNewPin.length > 0 && confirmNewPin !== newPin;
  const canSubmitPin =
    currentPin.length >= 4 && newPin.length >= 4 && confirmNewPin === newPin && !sameAsCurrent;

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />

      {/* Top bar: back + centered title, balanced by a same-width spacer */}
      <View className="flex-row items-center justify-between px-5 pt-2 pb-3">
        <BackButton onPress={() => navigation.goBack()} />
        <Text maxFontSizeMultiplier={1.4} accessibilityRole="header" style={{ ...TYPE.title, color: "#ffffff" }}>
          Security
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Protection summary: one sentence of status, then the facts behind it */}
          <View
            style={{
              borderRadius: 24,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: "rgba(0,200,81,0.22)",
              backgroundColor: SURFACE,
            }}
          >
            <Svg style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
              <Defs>
                <LinearGradient id="secureWash" x1="0" y1="0" x2="0.9" y2="1">
                  <Stop offset="0" stopColor={ACCENT} stopOpacity="0.16" />
                  <Stop offset="0.6" stopColor={ACCENT} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#secureWash)" />
            </Svg>

            <View style={{ padding: 20 }}>
              <View className="flex-row items-center" style={{ gap: 14 }}>
                <View
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 52,
                    height: 52,
                    backgroundColor: "rgba(0,200,81,0.14)",
                    borderWidth: 1,
                    borderColor: "rgba(0,200,81,0.32)",
                  }}
                >
                  <MaterialCommunityIcons name="shield-check" size={26} color={ACCENT} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={1.4} accessibilityRole="header" style={{ ...TYPE.heading, color: "#ffffff" }}>
                    {protectionTitle}
                  </Text>
                  {securityInfo.lastAccess ? (
                    <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.caption, color: MUTED, marginTop: 2 }}>
                      Last accessed {formatDate(securityInfo.lastAccess)}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={{ height: 1, backgroundColor: HAIRLINE, marginVertical: 16 }} />

              <View style={{ gap: 8 }}>
                <StatusLine icon="dialpad" label="PIN lock" value="On" good />
                <StatusLine
                  icon="fingerprint"
                  label="Biometric unlock"
                  value={biometricInfo.isEnabled ? "On" : biometricInfo.isSupported ? "Off" : "Unavailable"}
                  good={biometricInfo.isEnabled}
                />
                <StatusLine
                  icon="key-outline"
                  label="Key storage"
                  value={securityInfo.encryptionLevel || "Checking"}
                  good={hardwareKeys}
                />
              </View>
            </View>
          </View>

          <View style={{ marginTop: 32 }}>
            <SectionLabel>Unlock</SectionLabel>
            <Group>
              <Row
                icon="fingerprint"
                iconColor={biometricInfo.isEnabled ? ACCENT : "#ffffff"}
                title="Biometric unlock"
                subtitle={biometricSubtitle}
                onPress={handleToggleBiometric}
                accessibilityRole="switch"
                accessibilityState={{ checked: biometricInfo.isEnabled }}
                trailing={
                  busy === "biometric" ? (
                    <ActivityIndicator size="small" color={MUTED} />
                  ) : (
                    <Switch
                      value={biometricInfo.isEnabled}
                      onValueChange={handleToggleBiometric}
                      disabled={!biometricInfo.isSupported && !biometricInfo.isEnabled}
                      trackColor={{ false: "rgba(255,255,255,0.16)", true: ACCENT }}
                      thumbColor="#ffffff"
                      importantForAccessibility="no-hide-descendants"
                    />
                  )
                }
              />
              <Row
                icon="dialpad"
                title="Change PIN"
                subtitle="Used to sign in and reveal card details"
                onPress={toggleChangePinForm}
                expanded={showChangePinForm}
              />
              {showChangePinForm && (
                <View style={{ padding: 16, gap: 16 }}>
                  <PinField
                    label="Current PIN"
                    value={currentPin}
                    onChangeText={setCurrentPin}
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={() => newPinRef.current?.focus()}
                  />
                  <PinField
                    inputRef={newPinRef}
                    label="New PIN · 4–6 digits"
                    value={newPin}
                    onChangeText={(text) => {
                      setNewPin(text);
                      setNewPinDone(false);
                    }}
                    onBlur={() => setNewPinDone(newPin.length >= 4)}
                    error={sameAsCurrent ? "Choose a PIN different from your current one" : null}
                    returnKeyType="next"
                    onSubmitEditing={() => confirmPinRef.current?.focus()}
                  />
                  <PinField
                    inputRef={confirmPinRef}
                    label="Confirm new PIN"
                    value={confirmNewPin}
                    onChangeText={setConfirmNewPin}
                    error={mismatch ? "PINs don't match" : null}
                    returnKeyType="done"
                    onSubmitEditing={() => canSubmitPin && handleChangePIN()}
                  />
                  <Pressable
                    onPress={handleChangePIN}
                    disabled={!canSubmitPin || busy === "pin"}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !canSubmitPin, busy: busy === "pin" }}
                    android_ripple={{ color: "rgba(0,0,0,0.12)" }}
                    style={{
                      height: 52,
                      borderRadius: 26,
                      overflow: "hidden",
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      backgroundColor: canSubmitPin ? ACCENT : "rgba(255,255,255,0.06)",
                    }}
                  >
                    {busy === "pin" && <ActivityIndicator size="small" color={CTA_INK} />}
                    <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.button, color: canSubmitPin ? CTA_INK : PLACEHOLDER }}>
                      {busy === "pin" ? "Updating PIN" : "Update PIN"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </Group>
          </View>

          <View style={{ marginTop: 28 }}>
            <SectionLabel>Data</SectionLabel>
            <Group>
              <Row
                icon="delete-forever-outline"
                title="Delete all data"
                subtitle="Erase every card and your account from this device. This can't be undone."
                onPress={handleClearAllData}
                busy={busy === "delete"}
                danger
              />
            </Group>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <InvalidModal
        visible={showDisableBiometric}
        onCancel={() => setShowDisableBiometric(false)}
        onConfirm={disableBiometric}
        title="Turn off biometric unlock?"
        description="You'll need your PIN to sign in and reveal card details."
        icon="fingerprint-off"
        cancelText="Keep on"
        confirmText="Turn off"
      />

      {/* One step, guarded by the PIN: proof of ownership is the confirmation */}
      <InvalidModal
        visible={showPinModal}
        onCancel={() => {
          setShowPinModal(false);
          setConfirmationPin("");
        }}
        onConfirm={handlePinConfirmation}
        title="Delete all data?"
        description="Every card and your account will be permanently erased from this device. Enter your PIN to confirm."
        icon="delete-forever-outline"
        cancelText="Cancel"
        confirmText="Delete all"
        confirmDisabled={confirmationPin.length < 4}
        destructive
      >
        <TextInput
          value={confirmationPin}
          onChangeText={(text) => setConfirmationPin(text.replace(/\D/g, ""))}
          placeholder="••••"
          placeholderTextColor={PLACEHOLDER}
          accessibilityLabel="PIN"
          secureTextEntry
          autoFocus
          keyboardType="number-pad"
          maxLength={6}
          cursorColor={ACCENT}
          onSubmitEditing={() => confirmationPin.length >= 4 && handlePinConfirmation()}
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
    </SafeAreaView>
  );
};

export default SecuritySettings;
