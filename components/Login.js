import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StatusBar,
  Image,
  Alert,
  Animated,
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import SecureStorage from "../utils/SecureStorage";
import InvalidModal from "./InvalidModal";
import { TYPE } from "../constants/typography";

// Screen palette: same tokens as Home, Add Card, Profile and Security
const BG = "#101026";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const ACCENT = "#00c851";
const CTA_INK = "#04210e";
const ERROR = "#ff6b6b";

const PIN_MIN = 4;
const PIN_MAX = 6;
// Steps: "name" → "create" → "confirm" for a new account; "unlock" for a returning one
const SIGNUP_STEPS = ["name", "create", "confirm"];
const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

// Ambient accent light behind the header, the same green wash Security uses for "protected"
const Glow = () => (
  <Svg
    pointerEvents="none"
    style={{ position: "absolute", top: 0, left: 0, right: 0 }}
    width="100%"
    height={420}
  >
    <Defs>
      <RadialGradient id="loginGlow" cx="50%" cy="0%" rx="75%" ry="70%">
        <Stop offset="0" stopColor={ACCENT} stopOpacity="0.16" />
        <Stop offset="1" stopColor={ACCENT} stopOpacity="0" />
      </RadialGradient>
    </Defs>
    <Rect width="100%" height="100%" fill="url(#loginGlow)" />
  </Svg>
);

const BackButton = ({ onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel="Back"
    hitSlop={8}
    className="items-center justify-center rounded-full"
    style={{ width: 44, height: 44, backgroundColor: SURFACE, borderWidth: 1, borderColor: HAIRLINE }}
  >
    <MaterialCommunityIcons name="chevron-left" size={26} color="#ffffff" />
  </Pressable>
);

const Progress = ({ step }) => {
  const current = SIGNUP_STEPS.indexOf(step);
  return (
    <View
      accessible
      accessibilityLabel={`Step ${current + 1} of ${SIGNUP_STEPS.length}`}
      style={{ flexDirection: "row", gap: 6 }}
    >
      {SIGNUP_STEPS.map((s, i) => (
        <View
          key={s}
          style={{
            width: 28,
            height: 4,
            borderRadius: 2,
            backgroundColor: i <= current ? ACCENT : "rgba(255,255,255,0.14)",
          }}
        />
      ))}
    </View>
  );
};

const PrimaryButton = ({ label, onPress, disabled, busy }) => {
  const off = disabled && !busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      android_ripple={{ color: "rgba(0,0,0,0.12)" }}
      style={{
        height: 52,
        borderRadius: 26,
        overflow: "hidden",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        backgroundColor: off ? "rgba(255,255,255,0.06)" : ACCENT,
        borderWidth: 1,
        borderColor: off ? HAIRLINE : "rgba(255,255,255,0.2)",
      }}
    >
      {busy ? <ActivityIndicator size="small" color={CTA_INK} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.button, color: off ? PLACEHOLDER : CTA_INK }}>
        {label}
      </Text>
    </Pressable>
  );
};

// Slots grow from 4 to 6 as digits arrive, so the minimum length is visible before typing
const PinDots = ({ length, error, shake }) => (
  <Animated.View
    accessible
    accessibilityLabel={`PIN, ${length} of ${PIN_MAX} digits entered`}
    style={{
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 18,
      height: 24,
      transform: [{ translateX: shake }],
    }}
  >
    {Array.from({ length: Math.max(PIN_MIN, length) }, (_, i) => {
      const filled = i < length;
      return (
        <View
          key={i}
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            borderWidth: 1.5,
            borderColor: error ? ERROR : filled ? "#ffffff" : "rgba(255,255,255,0.4)",
            backgroundColor: filled ? (error ? ERROR : "#ffffff") : "transparent",
          }}
        />
      );
    })}
  </Animated.View>
);

// Static style: NativeWind's jsx runtime drops function-form styles, which shrank keys to their glyph
const Key = ({ label, onPress, onLongPress, size, disabled, children }) => (
  <View style={{ flex: 1, alignItems: "center" }}>
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: "rgba(255,255,255,0.12)", borderless: true, radius: size / 2 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
    >
      {children}
    </Pressable>
  </View>
);

const Keypad = ({ onDigit, onDelete, onClear, canDelete, left, size, disabled }) => (
  <View style={{ gap: 8 }}>
    {[...KEY_ROWS, ["left", "0", "delete"]].map((row) => (
      <View key={row.join("")} style={{ flexDirection: "row" }}>
        {row.map((key) => {
          if (key === "left") {
            return left ? (
              <Key key={key} size={size} disabled={disabled} label={left.label} onPress={left.onPress}>
                <MaterialCommunityIcons name={left.icon} size={30} color={ACCENT} />
              </Key>
            ) : (
              <View key={key} style={{ flex: 1 }} />
            );
          }
          if (key === "delete") {
            return canDelete ? (
              <Key
                key={key}
                size={size}
                disabled={disabled}
                label="Delete digit"
                onPress={onDelete}
                onLongPress={onClear}
              >
                <MaterialCommunityIcons name="backspace-outline" size={26} color="#ffffff" />
              </Key>
            ) : (
              <View key={key} style={{ flex: 1 }} />
            );
          }
          return (
            <Key key={key} size={size} disabled={disabled} label={key} onPress={() => onDigit(key)}>
              <Text maxFontSizeMultiplier={1.2} style={{ ...TYPE.keypad, color: "#ffffff" }}>
                {key}
              </Text>
            </Key>
          );
        })}
      </View>
    ))}
  </View>
);

const LoginScreen = ({ navigation }) => {
  const [step, setStep] = useState(null); // null until storage says which flow this is
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [firstPin, setFirstPin] = useState(""); // the PIN being confirmed
  const [isLoading, setIsLoading] = useState(false);
  const [accountAlreadyExists, setAccountAlreadyExists] = useState(false);
  const [biometricUsername, setBiometricUsername] = useState(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  // True when the username was typed here rather than restored, so it can be changed
  const [nameEditable, setNameEditable] = useState(false);
  const [profileImage, setProfileImage] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showBiometricOffer, setShowBiometricOffer] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const autoPrompted = useRef(false);
  const { height: screenHeight } = useWindowDimensions();
  const compact = screenHeight < 760;
  const keySize = compact ? 60 : 72;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        reduceMotion.current = enabled;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const checkExistingSetup = async () => {
      try {
        const accountExists = await SecureStorage.hasAccountBeenCreated();
        setAccountAlreadyExists(accountExists);

        let storedName = await SecureStorage.getBiometricUsername();
        let biometricOn = false;
        if (storedName) {
          setBiometricUsername(storedName);
          if (await SecureStorage.isBiometricEnabled(storedName)) {
            const setupCheck = await SecureStorage.checkAndRepairBiometricSetup(storedName);
            if (setupCheck.needsRepair) {
              console.warn("Biometric setup needs repair:", setupCheck.reason);
            } else {
              biometricOn = true;
            }
          }
        } else if (accountExists) {
          // No biometric username stored: prefill the primary username if we have one
          storedName = await SecureStorage.getPrimaryUsername();
        }
        setBiometricEnabled(biometricOn);

        setUsername(storedName || "");
        setNameEditable(!storedName);
        setPin("");
        setFirstPin("");
        setError(null);
        setNotice(null);
        // An existing account without a stored name asks for the name first, then unlocks
        setStep(storedName ? "unlock" : "name");

        if (storedName) {
          try {
            const savedProfile = await AsyncStorage.getItem(`profile_${storedName}`);
            setProfileImage(savedProfile ? JSON.parse(savedProfile).profileImage || null : null);
          } catch (e) {
            setProfileImage(null);
          }
        }

        // Also track device support so we can explain when biometrics are off
        try {
          const support = await SecureStorage.isBiometricSupported();
          setBiometricSupported(!!support?.isSupported);
        } catch (e) {
          setBiometricSupported(false);
        }

        // Offer the fingerprint once per visit; cancelling just leaves the keypad
        if (biometricOn && !autoPrompted.current) {
          autoPrompted.current = true;
          handleBiometricLogin(storedName, true);
        }
      } catch (error) {
        console.error("Error checking existing setup:", error);
        setStep((current) => current || "name");
      }
    };

    checkExistingSetup();

    // Add focus listener to refresh state when returning to login screen
    const unsubscribe = navigation.addListener("focus", () => {
      checkExistingSetup();
    });

    return unsubscribe;
  }, [navigation]);

  const canGoBack =
    step === "create" || step === "confirm" || (step === "unlock" && nameEditable);

  const goBack = () => {
    setPin("");
    setError(null);
    setNotice(null);
    if (step === "confirm") {
      setFirstPin("");
      setStep("create");
    } else {
      setStep("name");
    }
  };

  // Android back walks the steps instead of leaving the app mid-setup
  useEffect(() => {
    if (!canGoBack) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!isLoading) goBack();
      return true;
    });
    return () => sub.remove();
  }, [step, nameEditable, isLoading]);

  const navigateToHome = (username, pin) => {
    navigation.replace("Home", { username: username, userPin: pin });
  };

  // Wrong input: red dots, a short shake, then a clean slate for the next try
  const fail = (message, then) => {
    setError(message);
    const reset = () => {
      setPin("");
      if (then) then();
    };
    if (reduceMotion.current) {
      reset();
      return;
    }
    shake.setValue(0);
    Animated.sequence(
      [12, -12, 8, -8, 4, 0].map((toValue) =>
        Animated.timing(shake, { toValue, duration: 45, useNativeDriver: true })
      )
    ).start(reset);
  };

  const handleBiometricLogin = async (name, auto = false) => {
    if (!name) return;
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const stillEnabled = await SecureStorage.isBiometricEnabled(name);
      if (!stillEnabled) {
        setBiometricEnabled(false);
        setNotice("Biometric unlock is off. Enter your PIN.");
        return;
      }

      const storedPin = await SecureStorage.authenticateWithBiometrics(name);
      navigateToHome(name, storedPin);
    } catch (error) {
      const message = error?.message || "";
      if (message.includes("Biometric authentication failed")) {
        // Cancelled or not recognised: the keypad is right here, so no alert
        if (!auto) setNotice("Biometrics didn't go through. Enter your PIN.");
      } else {
        let errorMessage = "Please use your PIN to login";
        if (message.includes("Could not retrieve authentication data")) {
          errorMessage =
            "Biometric data not found. Please re-enable biometric authentication in Security Settings or use your PIN to login.";
        } else if (message.includes("not available")) {
          errorMessage =
            "Biometric authentication is not available on this device. Please use your PIN to login.";
        }
        Alert.alert("Biometric Authentication Failed", errorMessage, [{ text: "OK" }]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleNameContinue = async () => {
    if (!username.trim() || isLoading) return;
    Keyboard.dismiss();
    setError(null);
    setIsLoading(true);
    try {
      const userExists = await SecureStorage.userExists(username);
      setStep(userExists || accountAlreadyExists ? "unlock" : "create");
    } catch (error) {
      console.error("Error checking user existence:", error);
      setStep(accountAlreadyExists ? "unlock" : "create");
    } finally {
      setIsLoading(false);
    }
  };

  const submitUnlock = async (value) => {
    if (value.length < PIN_MIN) return;
    setIsLoading(true);
    try {
      const isValidPin = await SecureStorage.validateUserPin(username, value);
      if (isValidPin === null) {
        fail(`No account named "${username}" on this device.`);
        return;
      }
      if (!isValidPin) {
        fail("Wrong PIN. Try again.");
        return;
      }
      // Remember primary username for non-biometric flow
      await SecureStorage.setPrimaryUsername(username);
      navigateToHome(username, value);
    } catch (error) {
      fail("Something went wrong. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const continueCreate = (value) => {
    if (value.length < PIN_MIN) return;
    setFirstPin(value);
    setPin("");
    setStep("confirm");
  };

  const createAccount = async (value) => {
    setIsLoading(true);
    try {
      const success = await SecureStorage.storeUserPin(username, value);
      if (!success) {
        fail("Couldn't create your account. Try again.");
        return;
      }

      await SecureStorage.markAccountCreated();
      await SecureStorage.setPrimaryUsername(username);

      const biometricSupport = await SecureStorage.isBiometricSupported();
      if (biometricSupport.isSupported) {
        setShowBiometricOffer(true);
      } else {
        navigateToHome(username, value);
      }
    } catch (error) {
      fail("Something went wrong. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const submitConfirm = (value) => {
    if (value !== firstPin) {
      fail("PINs didn't match. Create your PIN again.", () => {
        setFirstPin("");
        setStep("create");
      });
      return;
    }
    createAccount(value);
  };

  const pressDigit = (digit) => {
    // Locked while checking, and while a wrong PIN is still shaking
    if (isLoading || (error && pin) || pin.length >= PIN_MAX) return;
    setError(null);
    setNotice(null);
    const next = pin + digit;
    setPin(next);

    if (step === "confirm") {
      if (next.length === firstPin.length) submitConfirm(next);
    } else if (next.length === PIN_MAX) {
      // Nothing longer is possible, so a full PIN submits itself
      if (step === "unlock") submitUnlock(next);
      else continueCreate(next);
    }
  };

  const goHomeAfterSetup = () => {
    setShowBiometricOffer(false);
    navigateToHome(username, firstPin);
  };

  const enableBiometric = async () => {
    setBiometricBusy(true);
    try {
      const permissionResult = await SecureStorage.requestBiometricPermission();
      setShowBiometricOffer(false);

      if (!permissionResult.granted) {
        Alert.alert("Biometric Setup Skipped", permissionResult.reason, [
          { text: "OK", onPress: goHomeAfterSetup },
        ]);
        return;
      }

      const enableResult = await SecureStorage.enableBiometricAuth(username, firstPin);
      if (enableResult) {
        // Next launch shows the fingerprint key, so success needs no alert
        goHomeAfterSetup();
      } else {
        Alert.alert(
          "Setup Failed",
          "Could not enable biometric authentication. You can enable it later in security settings.",
          [{ text: "OK", onPress: goHomeAfterSetup }]
        );
      }
    } catch (error) {
      console.error("Error setting up biometrics:", error);
      setShowBiometricOffer(false);
      Alert.alert(
        "Setup Error",
        "Could not set up biometric authentication. You can enable it later in security settings.",
        [{ text: "OK", onPress: goHomeAfterSetup }]
      );
    } finally {
      setBiometricBusy(false);
    }
  };

  if (!step) {
    return <View style={{ flex: 1, backgroundColor: BG }} />;
  }

  const isSignup = SIGNUP_STEPS.includes(step) && !accountAlreadyExists;

  const topBar = (
    <View className="flex-row items-center justify-between px-5 pt-2" style={{ height: 52 }}>
      {canGoBack ? <BackButton onPress={goBack} disabled={isLoading} /> : <View style={{ width: 44 }} />}
      {isSignup ? <Progress step={step} /> : null}
      <View style={{ width: 44 }} />
    </View>
  );

  const heading = (title, body) => (
    <>
      <Text
        maxFontSizeMultiplier={1.4}
        accessibilityRole="header"
        style={{ ...TYPE.title, color: "#ffffff", textAlign: "center" }}
      >
        {title}
      </Text>
      {body ? (
        <Text
          maxFontSizeMultiplier={1.4}
          style={{ ...TYPE.body, color: MUTED, textAlign: "center", marginTop: 8, maxWidth: 300 }}
        >
          {body}
        </Text>
      ) : null}
    </>
  );

  if (step === "name") {
    const returning = accountAlreadyExists;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
        <StatusBar barStyle="light-content" />
        <Glow />
        {topBar}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: 20 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={{ alignItems: "center", marginTop: compact ? 16 : 40 }}>
              <Image
                source={require("../assets/icon.png")}
                accessibilityIgnoresInvertColors
                style={{ width: 72, height: 72, borderRadius: 20, marginBottom: 20 }}
              />
              {returning
                ? heading("Welcome back", "Enter your username to unlock your cards.")
                : heading("Create your account", "Choose a username. It's saved only on this device.")}
            </View>

            <View style={{ marginTop: 32 }}>
              <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.label, color: MUTED, marginBottom: 8 }}>
                Username
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="e.g. alex"
                placeholderTextColor={PLACEHOLDER}
                accessibilityLabel="Username"
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="username"
                returnKeyType="next"
                onSubmitEditing={handleNameContinue}
                cursorColor={ACCENT}
                selectionColor="rgba(0,200,81,0.4)"
                className="rounded-[14px] px-4"
                style={{
                  ...TYPE.input,
                  color: "#ffffff",
                  minHeight: 52,
                  backgroundColor: SURFACE,
                  borderWidth: 1,
                  borderColor: HAIRLINE,
                }}
              />
            </View>

            <View style={{ flex: 1, minHeight: 24 }} />

            <PrimaryButton
              label="Continue"
              onPress={handleNameContinue}
              disabled={!username.trim()}
              busy={isLoading}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Keypad steps: unlock, create, confirm
  const copy = {
    unlock: { button: "Unlock" },
    create: {
      title: "Create a PIN",
      body: "4 to 6 digits. It encrypts your cards and can't be recovered, so keep it safe.",
      button: "Continue",
    },
    confirm: { title: "Confirm your PIN", body: "Enter the same PIN again.", button: "Create account" },
  }[step];

  const offHint =
    step === "unlock" && biometricSupported && !biometricEnabled
      ? "Biometric unlock is off. Turn it on in Security."
      : null;
  const status = error || notice || offHint;
  const ready = step === "confirm" ? pin.length === firstPin.length : pin.length >= PIN_MIN;
  const submit = () => {
    if (step === "unlock") submitUnlock(pin);
    else if (step === "create") continueCreate(pin);
    else submitConfirm(pin);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar barStyle="light-content" />
      <Glow />
      {topBar}
      <ScrollView
        bounces={false}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center", marginTop: compact ? 4 : 20 }}>
          {step === "unlock" ? (
            <>
              <View
                className="rounded-full"
                style={{ padding: 3, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", marginBottom: 16 }}
              >
                <Image
                  source={profileImage ? { uri: profileImage } : require("../assets/front.png")}
                  accessibilityIgnoresInvertColors
                  className="rounded-full"
                  style={{ width: compact ? 60 : 72, height: compact ? 60 : 72, resizeMode: "cover" }}
                />
              </View>
              <Text
                maxFontSizeMultiplier={1.4}
                accessibilityRole="header"
                numberOfLines={1}
                style={{ ...TYPE.title, color: "#ffffff", maxWidth: 300 }}
              >
                Welcome back, {username}
              </Text>
              <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED, marginTop: 6 }}>
                Enter your PIN to unlock your cards.
              </Text>
              {nameEditable ? (
                <Pressable onPress={goBack} accessibilityRole="button" hitSlop={10} style={{ marginTop: 6 }}>
                  <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.action, color: ACCENT }}>
                    Not you?
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <>
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: 56,
                  height: 56,
                  marginBottom: 16,
                  backgroundColor: "rgba(0,200,81,0.12)",
                  borderWidth: 1,
                  borderColor: "rgba(0,200,81,0.28)",
                }}
              >
                <MaterialCommunityIcons
                  name={step === "create" ? "shield-lock-outline" : "shield-check-outline"}
                  size={26}
                  color={ACCENT}
                />
              </View>
              {heading(copy.title, copy.body)}
            </>
          )}
        </View>

        <View style={{ marginTop: compact ? 24 : 36 }}>
          <PinDots length={pin.length} error={!!error} shake={shake} />
          {/* Fixed-height status line, so messages never push the keypad around */}
          <View
            accessibilityLiveRegion="polite"
            style={{ minHeight: 40, marginTop: 14, alignItems: "center", justifyContent: "center" }}
          >
            {isLoading && step === "unlock" && !pin ? (
              <ActivityIndicator size="small" color={MUTED} />
            ) : status ? (
              <View className="flex-row items-center" style={{ gap: 6, maxWidth: 320 }}>
                {error ? <MaterialCommunityIcons name="alert-circle-outline" size={15} color={ERROR} /> : null}
                <Text
                  maxFontSizeMultiplier={1.4}
                  style={{ ...TYPE.caption, color: error ? ERROR : MUTED, textAlign: "center" }}
                >
                  {status}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={{ flex: 1, minHeight: 8 }} />

        <Keypad
          size={keySize}
          disabled={isLoading}
          onDigit={pressDigit}
          onDelete={() => {
            setError(null);
            setPin((p) => p.slice(0, -1));
          }}
          onClear={() => setPin("")}
          canDelete={pin.length > 0}
          left={
            step === "unlock" && biometricEnabled && biometricUsername
              ? {
                  icon: "fingerprint",
                  label: "Unlock with biometrics",
                  onPress: () => handleBiometricLogin(biometricUsername),
                }
              : null
          }
        />

        <View style={{ marginTop: compact ? 12 : 20 }}>
          <PrimaryButton
            label={copy.button}
            onPress={submit}
            disabled={!ready || (!!error && !!pin)}
            busy={isLoading && !!pin}
          />
        </View>
      </ScrollView>

      <InvalidModal
        visible={showBiometricOffer}
        icon="fingerprint"
        title="Turn on biometric unlock?"
        description="Open your cards with your fingerprint or face instead of typing your PIN. You can change this anytime in Security."
        cancelText="Not now"
        confirmText="Turn on"
        confirmIcon="fingerprint"
        onCancel={goHomeAfterSetup}
        onConfirm={enableBiometric}
        busy={biometricBusy}
        // Opens right after the final PIN digit, over the keypad and Create account button
        backdropDismiss={false}
      />
    </SafeAreaView>
  );
};

export default LoginScreen;
