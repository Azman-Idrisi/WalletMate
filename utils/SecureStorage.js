import "react-native-get-random-values";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as LocalAuthentication from "expo-local-authentication";
import CryptoJS from "crypto-js";
import { Platform } from "react-native";

// Check if we're in a web environment
const isWeb = Platform.OS === "web" || typeof window !== "undefined";

const ENCRYPTION_KEY_SERVICE = "CardAppEncryptionKey";
const FALLBACK_KEY_STORAGE = "fallback_encryption_key";
const USER_PIN_PREFIX = "user_pin_";
const APP_SALT = "CardApp_Security_Salt_2024";
const ACCOUNT_CREATED_KEY = "account_created";
const BIOMETRIC_ENABLED_PREFIX = "biometric_enabled_";
const BIOMETRIC_USERNAME_KEY = "biometric_username";
const PRIMARY_USERNAME_KEY = "primary_username";
// shortcut: crypto-js PBKDF2 runs ~10k iterations/s on Hermes, so 20k keeps export/import near 2s;
// raise it (the count is stored per file) if a native PBKDF2 ever lands in the app
const BACKUP_KDF_ITERATIONS = 20000;
export const BACKUP_PASSWORD_MIN = 10;
const WRONG_BACKUP_PASSWORD = "Wrong backup password";

class SecureStorage {
  constructor() {
    this.encryptionKey = null;
    this.isKeychainSupported = false;
    this.userEncryptionKeys = new Map();
    this.cardCache = new Map();
    this.cacheTimestamps = new Map();
  }

  // Check if SecureStore is supported on current platform
  async checkKeychainSupport() {
    try {
      if (isWeb) {
        this.isKeychainSupported = false;
        return false;
      }

      if (SecureStore && typeof SecureStore.getItemAsync === "function") {
        try {
          await SecureStore.isAvailableAsync();
          this.isKeychainSupported = true;
          return true;
        } catch (secureStoreTestError) {
          console.warn(
            "SecureStore test failed:",
            secureStoreTestError.message
          );
          this.isKeychainSupported = false;
          return false;
        }
      }
    } catch (error) {
      console.warn(
        "SecureStore not supported on this platform:",
        error.message
      );
    }

    this.isKeychainSupported = false;
    return false;
  }

  // Generate a user-specific encryption key from PIN
  generateUserEncryptionKey(username, pin) {
    try {
      const cacheKey = CryptoJS.SHA256(`${username}_${pin}`).toString();
      if (this.userEncryptionKeys.has(cacheKey)) {
        return this.userEncryptionKeys.get(cacheKey);
      }

      const combined = `${username}_${pin}_${APP_SALT}`;

      try {
        const key = CryptoJS.PBKDF2(combined, APP_SALT, {
          keySize: 256 / 32,
          iterations: 1000,
        }).toString();

        this.userEncryptionKeys.set(cacheKey, key);
        return key;
      } catch (pbkdf2Error) {
        console.warn(
          "PBKDF2 failed, using SHA256 fallback:",
          pbkdf2Error.message
        );

        let key = CryptoJS.SHA256(`${username}_${pin}_${APP_SALT}`).toString();
        for (let i = 0; i < 100; i++) {
          key = CryptoJS.SHA256(key + APP_SALT).toString();
        }

        this.userEncryptionKeys.set(cacheKey, key);
        return key;
      }
    } catch (error) {
      console.error("Key generation error:", error);
      const fallbackKey = CryptoJS.SHA256(
        `${username}_${pin}_${APP_SALT}`
      ).toString();
      const cacheKey = `${username}_${pin}`;
      this.userEncryptionKeys.set(cacheKey, fallbackKey);
      return fallbackKey;
    }
  }

  // Store user PIN securely
  async storeUserPin(username, pin) {
    try {
      const hashedPin = CryptoJS.SHA256(
        `${pin}_${APP_SALT}_${username}`
      ).toString();

      if (this.isKeychainSupported) {
        try {
          await SecureStore.setItemAsync(
            `${USER_PIN_PREFIX}${username}`,
            hashedPin
          );
          return true;
        } catch (error) {
          console.warn(
            "Failed to store PIN in SecureStore, using AsyncStorage"
          );
        }
      }

      await AsyncStorage.setItem(`${USER_PIN_PREFIX}${username}`, hashedPin);
      return true;
    } catch (error) {
      return false;
    }
  }

  // Validate user PIN
  async validateUserPin(username, pin) {
    try {
      const hashedPin = CryptoJS.SHA256(
        `${pin}_${APP_SALT}_${username}`
      ).toString();
      let storedHashedPin = null;

      if (this.isKeychainSupported) {
        try {
          storedHashedPin = await SecureStore.getItemAsync(
            `${USER_PIN_PREFIX}${username}`
          );
        } catch (error) {
          console.warn(
            "Failed to get PIN from SecureStore, trying AsyncStorage"
          );
        }
      }

      if (!storedHashedPin) {
        storedHashedPin = await AsyncStorage.getItem(
          `${USER_PIN_PREFIX}${username}`
        );
      }

      if (!storedHashedPin) {
        return null;
      }

      return hashedPin === storedHashedPin;
    } catch (error) {
      return false;
    }
  }

  // Check if user exists (has a stored PIN)
  async userExists(username) {
    try {
      if (this.isKeychainSupported) {
        try {
          const storedPin = await SecureStore.getItemAsync(
            `${USER_PIN_PREFIX}${username}`
          );
          if (storedPin) {
            return true;
          }
        } catch (error) {
          console.warn("Error checking SecureStore for user");
        }
      }

      const storedPin = await AsyncStorage.getItem(
        `${USER_PIN_PREFIX}${username}`
      );
      return storedPin !== null;
    } catch (error) {
      return false;
    }
  }

  // Initialize or retrieve encryption key
  async initializeEncryptionKey() {
    try {
      await this.checkKeychainSupport();

      if (this.isKeychainSupported) {
        try {
          const storedKey = await SecureStore.getItemAsync(
            ENCRYPTION_KEY_SERVICE
          );
          if (storedKey) {
            this.encryptionKey = storedKey;
            return true;
          }
        } catch (secureStoreError) {
          console.warn(
            "Failed to access SecureStore, falling back to AsyncStorage:",
            secureStoreError.message
          );
          this.isKeychainSupported = false;
        }
      }

      let storedKey = await AsyncStorage.getItem(FALLBACK_KEY_STORAGE);

      if (storedKey) {
        this.encryptionKey = storedKey;
      } else {
        this.encryptionKey = this.generateEncryptionKey();

        if (this.isKeychainSupported) {
          try {
            await SecureStore.setItemAsync(
              ENCRYPTION_KEY_SERVICE,
              this.encryptionKey
            );
          } catch (secureStoreError) {
            console.warn(
              "Failed to store in SecureStore, using AsyncStorage:",
              secureStoreError.message
            );
            await AsyncStorage.setItem(
              FALLBACK_KEY_STORAGE,
              this.encryptionKey
            );
          }
        } else {
          await AsyncStorage.setItem(FALLBACK_KEY_STORAGE, this.encryptionKey);
        }
      }

      return true;
    } catch (error) {
      console.error("Error initializing encryption key:", error);

      if (!this.encryptionKey) {
        console.warn("Using session-only encryption key");
        try {
          this.encryptionKey = this.generateEncryptionKey();
        } catch (cryptoError) {
          console.error("Failed to generate encryption key:", cryptoError);
          this.encryptionKey = `fallback_${Date.now()}_${Math.random().toString(36)}`;
          console.warn("Using basic fallback encryption key");
        }
      }

      return false;
    }
  }

  // Generate a random encryption key
  generateEncryptionKey() {
    try {
      return CryptoJS.lib.WordArray.random(32).toString();
    } catch (error) {
      console.warn(
        "Native crypto not available, using fallback method:",
        error.message
      );

      if (
        typeof window !== "undefined" &&
        window.crypto &&
        window.crypto.getRandomValues
      ) {
        try {
          const array = new Uint8Array(32);
          window.crypto.getRandomValues(array);
          return Array.from(array, (byte) =>
            byte.toString(16).padStart(2, "0")
          ).join("");
        } catch (webCryptoError) {
          console.warn("Web Crypto API failed, using Math.random fallback");
        }
      }

      const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      let result = "";
      for (let i = 0; i < 64; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return result;
    }
  }

  // Encrypt data with user-specific key
  encryptWithUserKey(data, username, pin) {
    try {
      const userKey = this.generateUserEncryptionKey(username, pin);
      const dataString = JSON.stringify(data);

      const payload = {
        data: dataString,
        timestamp: Date.now(),
        checksum: CryptoJS.SHA256(dataString).toString(),
      };

      const payloadString = JSON.stringify(payload);
      const utf8PayloadString = CryptoJS.enc.Utf8.parse(payloadString);
      const encrypted = CryptoJS.AES.encrypt(
        utf8PayloadString,
        userKey
      ).toString();

      return encrypted;
    } catch (error) {
      console.error("Error encrypting with user key:", error);

      try {
        console.warn("Trying fallback encryption method");
        const userKey = this.generateUserEncryptionKey(username, pin);
        const dataString = JSON.stringify(data);

        const payload = {
          data: dataString,
          timestamp: Date.now(),
          checksum: CryptoJS.SHA256(dataString).toString(),
        };

        const encrypted = CryptoJS.AES.encrypt(
          JSON.stringify(payload),
          userKey
        ).toString();
        return encrypted;
      } catch (fallbackError) {
        console.error("Fallback encryption also failed:", fallbackError);
        throw error;
      }
    }
  }

  // Decrypt data with user-specific key
  decryptWithUserKey(encryptedData, username, pin) {
    try {
      const userKey = this.generateUserEncryptionKey(username, pin);

      try {
        const decrypted = CryptoJS.AES.decrypt(encryptedData, userKey);
        const decryptedString = decrypted.toString(CryptoJS.enc.Utf8);

        if (!decryptedString) {
          throw new Error("Empty decrypted string");
        }

        const payload = JSON.parse(decryptedString);

        if (payload.checksum) {
          const calculatedChecksum = CryptoJS.SHA256(payload.data).toString();
          if (calculatedChecksum !== payload.checksum) {
            throw new Error("Data integrity check failed");
          }
        }

        return JSON.parse(payload.data);
      } catch (utf8Error) {
        console.warn(
          "Primary decryption failed, trying alternative methods:",
          utf8Error.message
        );
        throw new Error(
          "Failed to decrypt data - invalid PIN or corrupted data"
        );
      }
    } catch (error) {
      console.error("Error decrypting with user key:", error);

      if (
        error.message.includes("invalid PIN") ||
        error.message.includes("corrupted data") ||
        error.message.includes("Malformed UTF-8")
      ) {
        throw new Error("Invalid PIN for this backup");
      }

      throw error;
    }
  }

  // Encrypt data (legacy method)
  encrypt(data) {
    try {
      if (!this.encryptionKey) {
        throw new Error("Encryption key not initialized");
      }

      const dataString = JSON.stringify(data);
      const encrypted = CryptoJS.AES.encrypt(
        dataString,
        this.encryptionKey
      ).toString();
      return encrypted;
    } catch (error) {
      console.error("Error encrypting data:", error);

      if (error.message.includes("Native crypto module")) {
        console.warn("Using fallback encoding due to crypto module issue");
        try {
          const dataString = JSON.stringify(data);
          if (typeof btoa !== "undefined") {
            return btoa(dataString);
          } else {
            return Buffer.from(dataString, "utf8").toString("base64");
          }
        } catch (fallbackError) {
          console.error("Fallback encoding also failed:", fallbackError);
          return "UNENCRYPTED:" + JSON.stringify(data);
        }
      }
      throw error;
    }
  }

  // Decrypt data (legacy method)
  decrypt(encryptedData) {
    try {
      if (!this.encryptionKey) {
        throw new Error("Encryption key not initialized");
      }

      const decrypted = CryptoJS.AES.decrypt(encryptedData, this.encryptionKey);
      const decryptedString = decrypted.toString(CryptoJS.enc.Utf8);

      if (!decryptedString) {
        throw new Error(
          "Failed to decrypt data - invalid key or corrupted data"
        );
      }

      return JSON.parse(decryptedString);
    } catch (error) {
      console.error("Error decrypting data:", error);

      if (
        error.message.includes("Native crypto module") ||
        error.message.includes("Failed to decrypt data")
      ) {
        console.warn("Attempting fallback decoding");
        try {
          if (encryptedData.startsWith("UNENCRYPTED:")) {
            return JSON.parse(encryptedData.substring(12));
          }

          let decoded;
          if (typeof atob !== "undefined") {
            decoded = atob(encryptedData);
          } else {
            decoded = Buffer.from(encryptedData, "base64").toString("utf8");
          }
          return JSON.parse(decoded);
        } catch (fallbackError) {
          console.error("Fallback decoding also failed:", fallbackError);
          return [];
        }
      }
      throw error;
    }
  }

  // Save encrypted card data with PIN protection
  async saveCardsWithPin(username, pin, cards) {
    try {
      const cacheKey = CryptoJS.SHA256(`${username}_${pin}`).toString();
      const currentTime = Date.now();

      this.cardCache.set(cacheKey, cards);
      this.cacheTimestamps.set(cacheKey, currentTime);

      const encryptedCards = this.encryptWithUserKey(cards, username, pin);
      await AsyncStorage.setItem(`secure_cards_${username}`, encryptedCards);
      await AsyncStorage.setItem(
        `cards_timestamp_${username}`,
        currentTime.toString()
      );

      return true;
    } catch (error) {
      console.error("Error saving encrypted cards with PIN:", error);
      return false;
    }
  }

  // Load and decrypt card data with PIN protection
  async loadCardsWithPin(username, pin) {
    try {
      const cacheKey = CryptoJS.SHA256(`${username}_${pin}`).toString();

      const cachedCards = this.cardCache.get(cacheKey);
      const cacheTimestamp = this.cacheTimestamps.get(cacheKey);

      if (cachedCards && cacheTimestamp) {
        const storedTimestamp = await AsyncStorage.getItem(
          `cards_timestamp_${username}`
        );
        if (storedTimestamp && parseInt(storedTimestamp) === cacheTimestamp) {
          return cachedCards;
        }
      }

      const encryptedCards = await AsyncStorage.getItem(
        `secure_cards_${username}`
      );

      if (!encryptedCards) {
        const emptyCards = [];
        this.cardCache.set(cacheKey, emptyCards);
        this.cacheTimestamps.set(cacheKey, Date.now());
        return emptyCards;
      }

      const decryptedCards = this.decryptWithUserKey(
        encryptedCards,
        username,
        pin
      );

      this.cardCache.set(cacheKey, decryptedCards);
      this.cacheTimestamps.set(cacheKey, Date.now());

      return decryptedCards;
    } catch (error) {
      console.error("Error loading encrypted cards with PIN:", error);
      throw error;
    }
  }

  // Save encrypted card data (legacy method for backward compatibility)
  async saveCards(username, cards) {
    try {
      if (!this.encryptionKey) {
        await this.initializeEncryptionKey();
      }

      const encryptedCards = this.encrypt(cards);
      await AsyncStorage.setItem(`encrypted_cards_${username}`, encryptedCards);
      await AsyncStorage.setItem(
        `cards_timestamp_${username}`,
        Date.now().toString()
      );

      return true;
    } catch (error) {
      console.error("Error saving encrypted cards:", error);
      return false;
    }
  }

  // Load and decrypt card data (legacy method for backward compatibility)
  async loadCards(username) {
    try {
      if (!this.encryptionKey) {
        await this.initializeEncryptionKey();
      }

      const encryptedCards = await AsyncStorage.getItem(
        `encrypted_cards_${username}`
      );

      if (!encryptedCards) {
        return [];
      }

      const decryptedCards = this.decrypt(encryptedCards);
      return decryptedCards;
    } catch (error) {
      console.error("Error loading encrypted cards:", error);
      return [];
    }
  }

  // Migrate existing plain text cards to encrypted storage
  async migrateExistingCards(username) {
    try {
      const plainTextCards = await AsyncStorage.getItem(`cards_${username}`);

      if (plainTextCards) {
        const cards = JSON.parse(plainTextCards);
        const success = await this.saveCards(username, cards);

        if (success) {
          await AsyncStorage.removeItem(`cards_${username}`);
          console.log("Successfully migrated cards to encrypted storage");
        }

        return cards;
      }

      return [];
    } catch (error) {
      console.error("Error migrating existing cards:", error);
      return [];
    }
  }

  // Clear all card data
  async clearCards(username) {
    try {
      await AsyncStorage.removeItem(`encrypted_cards_${username}`);
      await AsyncStorage.removeItem(`secure_cards_${username}`);
      await AsyncStorage.removeItem(`cards_timestamp_${username}`);
      await AsyncStorage.removeItem(`cards_${username}`);
      return true;
    } catch (error) {
      console.error("Error clearing encrypted cards:", error);
      return false;
    }
  }

  // Clear user data completely
  async clearUserData(username) {
    try {
      await this.clearCards(username);

      if (this.isKeychainSupported) {
        try {
          await SecureStore.deleteItemAsync(`${USER_PIN_PREFIX}${username}`);
        } catch (error) {
          console.warn("Error clearing PIN from SecureStore");
        }
      }

      await AsyncStorage.removeItem(`${USER_PIN_PREFIX}${username}`);
      await this.disableBiometricAuth(username);

      // Remove biometric username when completely clearing user data
      const biometricUsername = await this.getBiometricUsername();
      if (biometricUsername === username) {
        await AsyncStorage.removeItem(BIOMETRIC_USERNAME_KEY);
      }

      // Remove primary username reference if it matches this user
      try {
        const primaryUsername =
          await AsyncStorage.getItem(PRIMARY_USERNAME_KEY);
        if (primaryUsername === username) {
          await AsyncStorage.removeItem(PRIMARY_USERNAME_KEY);
        }
      } catch (error) {
        console.warn("Error clearing primary username reference");
      }

      await AsyncStorage.removeItem(`profile_${username}`);

      try {
        if (this.isKeychainSupported) {
          await SecureStore.deleteItemAsync(ENCRYPTION_KEY_SERVICE);
        }
        await AsyncStorage.removeItem(FALLBACK_KEY_STORAGE);
        this.encryptionKey = null;
      } catch (error) {
        console.warn("Error clearing encryption keys");
      }

      await this.markAccountCreated(false);

      this.userEncryptionKeys.clear();
      this.cardCache.clear();
      this.cacheTimestamps.clear();

      return true;
    } catch (error) {
      console.error("Error clearing user data:", error);
      return false;
    }
  }

  // Check if keychain is available
  async isKeychainAvailable() {
    try {
      return await this.checkKeychainSupport();
    } catch (error) {
      console.warn("Keychain not available:", error);
      return false;
    }
  }

  // Verify data integrity
  async verifyDataIntegrity(username) {
    try {
      const encryptedCards = await AsyncStorage.getItem(
        `encrypted_cards_${username}`
      );
      if (!encryptedCards) return true;

      const decryptedCards = this.decrypt(encryptedCards);
      return Array.isArray(decryptedCards);
    } catch (error) {
      console.error("Data integrity check failed:", error);
      return false;
    }
  }

  // One PBKDF2 run, split into separate cipher and MAC keys so a wrong password fails the MAC check
  deriveBackupKeys(password, salt, iterations) {
    const master = CryptoJS.PBKDF2(password, salt, {
      keySize: 256 / 32,
      iterations,
      hasher: CryptoJS.algo.SHA256,
    });
    return {
      encKey: CryptoJS.HmacSHA256("enc", master),
      macKey: CryptoJS.HmacSHA256("mac", master),
    };
  }

  // MAC covers the KDF params too, so they can't be swapped without detection
  backupMac(container, macKey) {
    const signed = [container.version, container.kdf.iterations, container.kdf.salt, container.iv, container.data];
    return CryptoJS.HmacSHA256(signed.join("."), macKey).toString();
  }

  isEncryptedBackup(backupContent) {
    try {
      return JSON.parse(backupContent).encrypted === true;
    } catch (error) {
      return false;
    }
  }

  // Create portable backup that can be imported by any user, encrypted with a backup password
  async createPortableBackup(backupData, password) {
    if (!password || password.length < BACKUP_PASSWORD_MIN) {
      throw new Error(`Backup password must be at least ${BACKUP_PASSWORD_MIN} characters`);
    }
    try {
      const backupPayload = {
        ...backupData,
        integrity: CryptoJS.SHA256(JSON.stringify(backupData.cards)).toString(),
        appVersion: "3.0.0",
        isPortable: true,
      };

      const salt = CryptoJS.lib.WordArray.random(16);
      const iv = CryptoJS.lib.WordArray.random(16);
      const { encKey, macKey } = this.deriveBackupKeys(password, salt, BACKUP_KDF_ITERATIONS);
      const ciphertext = CryptoJS.AES.encrypt(JSON.stringify(backupPayload), encKey, { iv }).ciphertext;

      const backupContainer = {
        isCardAppBackup: true,
        version: "3.0",
        isPortable: true,
        encrypted: true,
        kdf: { name: "PBKDF2-SHA256", iterations: BACKUP_KDF_ITERATIONS, salt: salt.toString() },
        cipher: "AES-256-CBC",
        iv: iv.toString(),
        data: ciphertext.toString(CryptoJS.enc.Base64),
      };
      backupContainer.mac = this.backupMac(backupContainer, macKey);

      return JSON.stringify(backupContainer, null, 2);
    } catch (error) {
      console.error("Error creating portable backup:", error);
      throw new Error("Failed to create portable backup");
    }
  }

  decryptBackup(backupContainer, password) {
    const { kdf, iv, data, mac } = backupContainer;
    if (!kdf || !iv || !data || !mac) {
      throw new Error("Backup file missing data");
    }
    const { encKey, macKey } = this.deriveBackupKeys(
      password || "",
      CryptoJS.enc.Hex.parse(kdf.salt),
      kdf.iterations
    );
    if (this.backupMac(backupContainer, macKey) !== mac) {
      throw new Error(WRONG_BACKUP_PASSWORD);
    }
    const plain = CryptoJS.AES.decrypt(
      { ciphertext: CryptoJS.enc.Base64.parse(data) },
      encKey,
      { iv: CryptoJS.enc.Hex.parse(iv) }
    );
    return JSON.parse(plain.toString(CryptoJS.enc.Utf8));
  }

  // Restore data from portable backup
  async restoreFromPortableBackup(backupContent, password) {
    try {
      let backupContainer;
      try {
        backupContainer = JSON.parse(backupContent);
      } catch (parseError) {
        console.error("Failed to parse backup file:", parseError);
        throw new Error("Invalid backup file format - not valid JSON");
      }

      if (!backupContainer.isCardAppBackup) {
        console.error("Backup container missing isCardAppBackup flag");
        throw new Error("This is not a valid CardApp backup file");
      }

      if (backupContainer.version === "1.0" && !backupContainer.isPortable) {
        console.error("Legacy backup detected - requires original PIN");
        throw new Error(
          "This is a legacy backup that requires the original PIN. Please use a newer backup format."
        );
      }

      const encrypted = backupContainer.version === "3.0" && backupContainer.encrypted === true;
      // 2.0 backups are plain JSON; still readable so older backup files keep working
      if (encrypted || (backupContainer.version === "2.0" && backupContainer.isPortable)) {
        const backupData = encrypted
          ? this.decryptBackup(backupContainer, password)
          : backupContainer.data;

        if (!backupData) {
          throw new Error("Backup file missing data");
        }

        if (backupData.integrity && backupData.cards) {
          try {
            const currentIntegrity = CryptoJS.SHA256(
              JSON.stringify(backupData.cards)
            ).toString();
            if (currentIntegrity !== backupData.integrity) {
              throw new Error(
                "Backup integrity check failed - data may be corrupted"
              );
            }
          } catch (integrityError) {
            throw new Error("Failed to verify backup integrity");
          }
        }

        if (!backupData.cards || !Array.isArray(backupData.cards)) {
          throw new Error(
            "Invalid cards data in backup - expected array of cards"
          );
        }

        return {
          cards: backupData.cards,
          metadata: {
            exportDate: backupData.exportDate || new Date().toISOString(),
            cardsCount: backupData.cardsCount || backupData.cards.length,
            appVersion: backupData.appVersion || "2.0.0",
            isPortable: true,
            encrypted,
          },
        };
      }

      throw new Error(`Unsupported backup version: ${backupContainer.version}`);
    } catch (error) {
      if (error.message === WRONG_BACKUP_PASSWORD) {
        throw error; // expected user error, the caller asks again
      }
      console.error("Error restoring from portable backup:", error);

      if (error.message.includes("legacy backup")) {
        throw new Error(
          "This backup requires the original PIN and cannot be imported to a new account"
        );
      } else if (error.message.includes("not valid JSON")) {
        throw new Error("The selected file is not a valid backup file");
      } else if (error.message.includes("not a valid CardApp backup")) {
        throw new Error("This file was not created by CardApp");
      } else if (error.message.includes("Unsupported backup version")) {
        throw new Error(
          "This backup was created with an incompatible version of CardApp"
        );
      }

      throw new Error(`Failed to restore backup: ${error.message}`);
    }
  }

  // Get last access time
  async getLastAccessTime(username) {
    try {
      const timestamp = await AsyncStorage.getItem(
        `cards_timestamp_${username}`
      );
      return timestamp ? new Date(parseInt(timestamp)) : null;
    } catch (error) {
      console.error("Error getting last access time:", error);
      return null;
    }
  }

  // Check if any account has been created
  async hasAccountBeenCreated() {
    try {
      const accountCreated = await AsyncStorage.getItem(ACCOUNT_CREATED_KEY);
      return accountCreated === "true";
    } catch (error) {
      console.error("Error checking if account has been created:", error);
      return false;
    }
  }

  // Mark that an account has been created
  async markAccountCreated(created = true) {
    try {
      if (created) {
        await AsyncStorage.setItem(ACCOUNT_CREATED_KEY, "true");
      } else {
        await AsyncStorage.removeItem(ACCOUNT_CREATED_KEY);
      }
      return true;
    } catch (error) {
      console.error("Error marking account as created:", error);
      return false;
    }
  }

  // Check if biometric authentication is supported
  async isBiometricSupported() {
    try {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      const supportedTypes =
        await LocalAuthentication.supportedAuthenticationTypesAsync();

      return {
        isSupported: compatible && enrolled,
        supportedTypes,
        hasHardware: compatible,
        isEnrolled: enrolled,
      };
    } catch (error) {
      console.error("Error checking biometric support:", error);
      return {
        isSupported: false,
        supportedTypes: [],
        hasHardware: false,
        isEnrolled: false,
      };
    }
  }

  // Enable biometric authentication for a user
  async enableBiometricAuth(username, pin) {
    try {
      const biometricInfo = await this.isBiometricSupported();

      if (!biometricInfo.isSupported) {
        throw new Error(
          "Biometric authentication is not available on this device"
        );
      }

      await this.checkKeychainSupport();
      await AsyncStorage.setItem(BIOMETRIC_USERNAME_KEY, username);

      if (this.isKeychainSupported) {
        try {
          await SecureStore.setItemAsync(
            `${BIOMETRIC_ENABLED_PREFIX}${username}`,
            pin
          );
        } catch (secureStoreError) {
          console.error(
            "Error storing biometric credentials in SecureStore:",
            secureStoreError
          );
          const encryptedPin = CryptoJS.AES.encrypt(
            pin,
            `${username}_${APP_SALT}`
          ).toString();
          await AsyncStorage.setItem(
            `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`,
            encryptedPin
          );
        }
      } else {
        const encryptedPin = CryptoJS.AES.encrypt(
          pin,
          `${username}_${APP_SALT}`
        ).toString();
        await AsyncStorage.setItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`,
          encryptedPin
        );
      }

      await AsyncStorage.setItem(
        `${BIOMETRIC_ENABLED_PREFIX}${username}`,
        "true"
      );

      return true;
    } catch (error) {
      console.error("Error enabling biometric authentication:", error);
      return false;
    }
  }

  // Check if biometric authentication is enabled for a user
  async isBiometricEnabled(username) {
    try {
      const enabled = await AsyncStorage.getItem(
        `${BIOMETRIC_ENABLED_PREFIX}${username}`
      );
      return enabled === "true";
    } catch (error) {
      console.error("Error checking if biometric is enabled:", error);
      return false;
    }
  }

  // Get the username associated with biometric authentication
  async getBiometricUsername() {
    try {
      const username = await AsyncStorage.getItem(BIOMETRIC_USERNAME_KEY);
      return username;
    } catch (error) {
      console.error("Error getting biometric username:", error);
      return null;
    }
  }

  // Primary username storage (used when biometrics are not enabled)
  async setPrimaryUsername(username) {
    try {
      await AsyncStorage.setItem(PRIMARY_USERNAME_KEY, username);
      return true;
    } catch (error) {
      console.error("Error setting primary username:", error);
      return false;
    }
  }

  async getPrimaryUsername() {
    try {
      const username = await AsyncStorage.getItem(PRIMARY_USERNAME_KEY);
      return username;
    } catch (error) {
      console.error("Error getting primary username:", error);
      return null;
    }
  }

  // Authenticate with biometrics and get user PIN
  async authenticateWithBiometrics(username) {
    try {
      const biometricInfo = await this.isBiometricSupported();

      if (!biometricInfo.isSupported) {
        throw new Error("Biometric authentication is not available");
      }

      const isEnabled = await this.isBiometricEnabled(username);
      if (!isEnabled) {
        throw new Error(
          "Biometric authentication is not enabled for this user"
        );
      }

      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: "Use your biometric to access your cards",
        fallbackLabel: "Use PIN instead",
        cancelLabel: "Cancel",
        disableDeviceFallback: false,
      });

      if (!authResult.success) {
        throw new Error("Biometric authentication failed");
      }

      await this.checkKeychainSupport();

      if (this.isKeychainSupported) {
        try {
          const storedPin = await SecureStore.getItemAsync(
            `${BIOMETRIC_ENABLED_PREFIX}${username}`
          );
          if (storedPin) {
            return storedPin;
          }
        } catch (error) {
          console.error("Error retrieving PIN from SecureStore:", error);
        }
      }

      try {
        const encryptedPin = await AsyncStorage.getItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`
        );
        if (encryptedPin) {
          const decryptedPin = CryptoJS.AES.decrypt(
            encryptedPin,
            `${username}_${APP_SALT}`
          ).toString(CryptoJS.enc.Utf8);
          if (decryptedPin) {
            return decryptedPin;
          }
        }
      } catch (error) {
        console.error("Error retrieving PIN from AsyncStorage backup:", error);
      }

      throw new Error("Could not retrieve authentication data");
    } catch (error) {
      // Callers show the outcome; a cancelled prompt is expected, not an app error worth logging
      throw error;
    }
  }

  // Disable biometric authentication for a user
  async disableBiometricAuth(username) {
    try {
      if (this.isKeychainSupported) {
        try {
          await SecureStore.deleteItemAsync(
            `${BIOMETRIC_ENABLED_PREFIX}${username}`
          );
        } catch (error) {
          console.warn("Error removing biometric credentials from SecureStore");
        }
      }

      try {
        await AsyncStorage.removeItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`
        );
      } catch (error) {
        console.warn("Error removing backup PIN from AsyncStorage");
      }

      await AsyncStorage.removeItem(`${BIOMETRIC_ENABLED_PREFIX}${username}`);

      // Don't remove the biometric username when disabling biometric auth
      // This preserves the existing user state for login screen
      // Only remove it when completely clearing user data

      return true;
    } catch (error) {
      console.error("Error disabling biometric authentication:", error);
      return false;
    }
  }

  // Request biometric permission
  async requestBiometricPermission() {
    try {
      const biometricInfo = await this.isBiometricSupported();

      if (!biometricInfo.hasHardware) {
        return {
          granted: false,
          reason: "Biometric hardware not available on this device",
        };
      }

      if (!biometricInfo.isEnrolled) {
        return {
          granted: false,
          reason:
            "No biometrics enrolled on this device. Please set up biometrics in your device settings.",
        };
      }

      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: "Enable biometric login for quick access to your cards",
        fallbackLabel: "Skip for now",
        cancelLabel: "Skip",
        disableDeviceFallback: false,
      });

      return {
        granted: authResult.success,
        reason: authResult.success
          ? "Permission granted"
          : "Permission denied or cancelled",
      };
    } catch (error) {
      console.error("Error requesting biometric permission:", error);
      return {
        granted: false,
        reason: "Error requesting biometric permission",
      };
    }
  }

  // Change user PIN and re-encrypt all data
  async changeUserPin(username, oldPin, newPin) {
    try {
      // Load existing cards with old PIN
      const existingCards = await this.loadCardsWithPin(username, oldPin);

      // Store new PIN
      const success = await this.storeUserPin(username, newPin);
      if (!success) {
        throw new Error("Failed to store new PIN");
      }

      // Clear all old card storage
      await AsyncStorage.removeItem(`encrypted_cards_${username}`);
      await AsyncStorage.removeItem(`cards_${username}`);

      // Save cards with new PIN if any exist
      if (existingCards.length > 0) {
        await this.saveCardsWithPin(username, newPin, existingCards);
      }

      // Update biometric authentication if enabled
      const biometricEnabled = await this.isBiometricEnabled(username);
      if (biometricEnabled) {
        await this.disableBiometricAuth(username);
        await this.enableBiometricAuth(username, newPin);
      }

      return true;
    } catch (error) {
      console.error("Error changing PIN:", error);
      throw error;
    }
  }

  // Check and repair biometric authentication setup
  async checkAndRepairBiometricSetup(username) {
    try {
      const isEnabled = await this.isBiometricEnabled(username);

      if (!isEnabled) {
        return { needsRepair: false, reason: "Biometric not enabled" };
      }

      let hasSecureStoreData = false;
      if (this.isKeychainSupported) {
        try {
          const storedPin = await SecureStore.getItemAsync(
            `${BIOMETRIC_ENABLED_PREFIX}${username}`
          );
          hasSecureStoreData = !!storedPin;
        } catch (error) {
          console.warn("SecureStore data check failed:", error);
        }
      }

      let hasBackupData = false;
      try {
        const backupData = await AsyncStorage.getItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`
        );
        hasBackupData = !!backupData;
      } catch (error) {
        console.warn("Backup data check failed:", error);
      }

      if (!hasSecureStoreData && !hasBackupData) {
        return {
          needsRepair: true,
          reason:
            "No biometric data found in either SecureStore or backup storage",
        };
      }

      return { needsRepair: false, reason: "Biometric setup is valid" };
    } catch (error) {
      console.error("Error checking biometric setup:", error);
      return {
        needsRepair: true,
        reason: "Error checking biometric setup: " + error.message,
      };
    }
  }
}

// Export singleton instance
export default new SecureStorage();
