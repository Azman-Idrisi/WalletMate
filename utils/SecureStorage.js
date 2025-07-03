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
const APP_SALT = "CardApp_Security_Salt_2024"; // Static salt for additional security
const ACCOUNT_CREATED_KEY = "account_created";
const BIOMETRIC_ENABLED_PREFIX = "biometric_enabled_";
const BIOMETRIC_USERNAME_KEY = "biometric_username";

class SecureStorage {
  constructor() {
    this.encryptionKey = null;
    this.isKeychainSupported = false;
    this.userEncryptionKeys = new Map(); // Cache user-specific keys
    this.cardCache = new Map(); // Cache for cards to avoid repeated encryption/decryption
    this.cacheTimestamps = new Map(); // Track cache freshness
  }

  // Check if SecureStore is supported on current platform
  async checkKeychainSupport() {
    try {
      // Check if we're on a supported platform
      if (isWeb) {
        this.isKeychainSupported = false;
        return false;
      }

      // Test if SecureStore is available and functional
      if (SecureStore && typeof SecureStore.getItemAsync === "function") {
        try {
          // Try a simple operation to verify SecureStore is working
          await SecureStore.isAvailableAsync();
          this.isKeychainSupported = true;
          return true;
        } catch (secureStoreTestError) {
          console.warn(
            "SecureStore test failed:",
            secureStoreTestError.message
          );
          // Fallback to AsyncStorage if SecureStore fails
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
      // Check cache first
      const cacheKey = `${username}_${pin}`;
      if (this.userEncryptionKeys.has(cacheKey)) {
        return this.userEncryptionKeys.get(cacheKey);
      }

      // Combine username, PIN, and app salt for unique key generation
      const combined = `${username}_${pin}_${APP_SALT}`;

      // Use PBKDF2 for key derivation with fewer iterations for better performance
      try {
        const key = CryptoJS.PBKDF2(combined, APP_SALT, {
          keySize: 256 / 32,
          iterations: 1000, // Reduced from 10000 for better performance
        }).toString();

        // Cache the key
        this.userEncryptionKeys.set(cacheKey, key);
        return key;
      } catch (pbkdf2Error) {
        console.warn(
          "PBKDF2 failed, using SHA256 fallback:",
          pbkdf2Error.message
        );

        // Fallback to multiple SHA256 rounds for better security
        let key = CryptoJS.SHA256(`${username}_${pin}_${APP_SALT}`).toString();

        // Apply multiple rounds of hashing for better security
        for (let i = 0; i < 100; i++) {
          key = CryptoJS.SHA256(key + APP_SALT).toString();
        }

        // Cache the key
        this.userEncryptionKeys.set(cacheKey, key);
        return key;
      }
    } catch (error) {
      console.error("Key generation error:", error);

      // Ultimate fallback to simple SHA256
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

      // Fallback to AsyncStorage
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
        // No PIN stored, this might be a new user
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
      // First check if keychain is supported
      await this.checkKeychainSupport();

      if (this.isKeychainSupported) {
        // Try to retrieve existing encryption key from SecureStore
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

      // Fallback: Try to get key from AsyncStorage
      let storedKey = await AsyncStorage.getItem(FALLBACK_KEY_STORAGE);

      if (storedKey) {
        this.encryptionKey = storedKey;
      } else {
        // Generate new encryption key
        this.encryptionKey = this.generateEncryptionKey();

        // Try to store in SecureStore first, then fallback to AsyncStorage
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
          // Store in AsyncStorage as fallback
          await AsyncStorage.setItem(FALLBACK_KEY_STORAGE, this.encryptionKey);
        }
      }

      return true;
    } catch (error) {
      console.error("Error initializing encryption key:", error);

      // Last resort: generate a session-only key
      if (!this.encryptionKey) {
        console.warn("Using session-only encryption key");
        try {
          this.encryptionKey = this.generateEncryptionKey();
        } catch (cryptoError) {
          console.error("Failed to generate encryption key:", cryptoError);
          // Ultimate fallback: use a simple key based on timestamp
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
      // Try to use native crypto first
      return CryptoJS.lib.WordArray.random(32).toString();
    } catch (error) {
      console.warn(
        "Native crypto not available, using fallback method:",
        error.message
      );

      // Enhanced fallback: Try Web Crypto API if available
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

      // Final fallback: Generate pseudo-random key using Math.random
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

      // Add timestamp and checksum for integrity
      const payload = {
        data: dataString,
        timestamp: Date.now(),
        checksum: CryptoJS.SHA256(dataString).toString(),
      };

      const payloadString = JSON.stringify(payload);

      // Ensure consistent encoding by explicitly converting to UTF-8
      const utf8PayloadString = CryptoJS.enc.Utf8.parse(payloadString);
      const encrypted = CryptoJS.AES.encrypt(
        utf8PayloadString,
        userKey
      ).toString();

      return encrypted;
    } catch (error) {
      console.error("Error encrypting with user key:", error);

      // Fallback to simple encryption without UTF-8 parsing
      try {
        console.warn("Trying fallback encryption method");
        const userKey = this.generateUserEncryptionKey(username, pin);
        const dataString = JSON.stringify(data);

        // Simple payload without complex encoding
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

      // Try primary decryption method
      try {
        const decrypted = CryptoJS.AES.decrypt(encryptedData, userKey);
        const decryptedString = decrypted.toString(CryptoJS.enc.Utf8);

        if (!decryptedString) {
          throw new Error("Empty decrypted string");
        }

        const payload = JSON.parse(decryptedString);

        // Verify data integrity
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

        // Fallback 1: Try different encoding
        try {
          const decrypted = CryptoJS.AES.decrypt(encryptedData, userKey);
          const decryptedBytes = decrypted.toString(CryptoJS.enc.Base64);

          if (!decryptedBytes) {
            throw new Error("No decrypted bytes");
          }

          // Convert base64 to string
          let decryptedString;
          if (typeof atob !== "undefined") {
            decryptedString = atob(decryptedBytes);
          } else {
            decryptedString = Buffer.from(decryptedBytes, "base64").toString(
              "utf8"
            );
          }

          const payload = JSON.parse(decryptedString);

          // Verify data integrity
          if (payload.checksum) {
            const calculatedChecksum = CryptoJS.SHA256(payload.data).toString();
            if (calculatedChecksum !== payload.checksum) {
              throw new Error("Data integrity check failed");
            }
          }

          return JSON.parse(payload.data);
        } catch (base64Error) {
          console.warn("Base64 decryption failed:", base64Error.message);

          // Fallback 2: Try raw word array to string conversion
          try {
            const decrypted = CryptoJS.AES.decrypt(encryptedData, userKey);

            // Convert word array to hex, then to string
            const hexString = decrypted.toString(CryptoJS.enc.Hex);
            if (!hexString) {
              throw new Error("No hex string");
            }

            // Convert hex to UTF-8 string
            let decryptedString = "";
            for (let i = 0; i < hexString.length; i += 2) {
              const byte = parseInt(hexString.substr(i, 2), 16);
              if (byte === 0) break; // Stop at null terminator
              decryptedString += String.fromCharCode(byte);
            }

            if (!decryptedString) {
              throw new Error("No decrypted string from hex");
            }

            const payload = JSON.parse(decryptedString);

            // Verify data integrity
            if (payload.checksum) {
              const calculatedChecksum = CryptoJS.SHA256(
                payload.data
              ).toString();
              if (calculatedChecksum !== payload.checksum) {
                throw new Error("Data integrity check failed");
              }
            }

            return JSON.parse(payload.data);
          } catch (hexError) {
            console.warn("Hex decryption failed:", hexError.message);
            throw new Error(
              "Failed to decrypt data - invalid PIN or corrupted data"
            );
          }
        }
      }
    } catch (error) {
      console.error("Error decrypting with user key:", error);

      // If it's a PIN validation error, throw a more specific error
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

  // Encrypt data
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

      // Fallback: Return base64 encoded data with a warning
      if (error.message.includes("Native crypto module")) {
        console.warn("Using fallback encoding due to crypto module issue");
        try {
          const dataString = JSON.stringify(data);
          if (typeof btoa !== "undefined") {
            return btoa(dataString); // Base64 encoding as fallback
          } else {
            // For environments without btoa
            return Buffer.from(dataString, "utf8").toString("base64");
          }
        } catch (fallbackError) {
          console.error("Fallback encoding also failed:", fallbackError);
          // Last resort: return stringified data with a prefix
          return "UNENCRYPTED:" + JSON.stringify(data);
        }
      }
      throw error;
    }
  }

  // Decrypt data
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

      // Fallback: Try base64 decoding if AES fails
      if (
        error.message.includes("Native crypto module") ||
        error.message.includes("Failed to decrypt data")
      ) {
        console.warn("Attempting fallback decoding");
        try {
          // Check for unencrypted data first
          if (encryptedData.startsWith("UNENCRYPTED:")) {
            return JSON.parse(encryptedData.substring(12));
          }

          // Try base64 decoding
          let decoded;
          if (typeof atob !== "undefined") {
            decoded = atob(encryptedData);
          } else {
            // For environments without atob
            decoded = Buffer.from(encryptedData, "base64").toString("utf8");
          }
          return JSON.parse(decoded);
        } catch (fallbackError) {
          console.error("Fallback decoding also failed:", fallbackError);
          // Return empty array as last resort for card data
          return [];
        }
      }
      throw error;
    }
  }

  // Save encrypted card data with PIN protection (optimized with caching)
  async saveCardsWithPin(username, pin, cards) {
    try {
      const cacheKey = `${username}_${pin}`;
      const currentTime = Date.now();

      // Cache the cards for faster subsequent access
      this.cardCache.set(cacheKey, cards);
      this.cacheTimestamps.set(cacheKey, currentTime);

      const encryptedCards = this.encryptWithUserKey(cards, username, pin);
      await AsyncStorage.setItem(`secure_cards_${username}`, encryptedCards);

      // Save timestamp for security auditing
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

  // Load and decrypt card data with PIN protection (optimized with caching)
  async loadCardsWithPin(username, pin) {
    try {
      const cacheKey = `${username}_${pin}`;

      // Check if we have fresh cached data
      const cachedCards = this.cardCache.get(cacheKey);
      const cacheTimestamp = this.cacheTimestamps.get(cacheKey);

      if (cachedCards && cacheTimestamp) {
        // Check if storage timestamp matches cache timestamp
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

      // Update cache
      this.cardCache.set(cacheKey, decryptedCards);
      this.cacheTimestamps.set(cacheKey, Date.now());

      return decryptedCards;
    } catch (error) {
      console.error("Error loading encrypted cards with PIN:", error);
      throw error; // Re-throw to handle incorrect PIN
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

      // Also save a timestamp for security auditing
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

        // Save as encrypted
        const success = await this.saveCards(username, cards);

        if (success) {
          // Remove old plain text storage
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

  // Clear all card data (for logout or security purposes)
  async clearCards(username) {
    try {
      await AsyncStorage.removeItem(`encrypted_cards_${username}`);
      await AsyncStorage.removeItem(`secure_cards_${username}`);
      await AsyncStorage.removeItem(`cards_timestamp_${username}`);
      // Also clear legacy plain text storage (just in case)
      await AsyncStorage.removeItem(`cards_${username}`);
      return true;
    } catch (error) {
      console.error("Error clearing encrypted cards:", error);
      return false;
    }
  }

  // Clear user data completely (including PIN and cache)
  async clearUserData(username) {
    try {
      // Clear cards
      await this.clearCards(username);

      // Clear PIN from SecureStore
      if (this.isKeychainSupported) {
        try {
          await SecureStore.deleteItemAsync(`${USER_PIN_PREFIX}${username}`);
        } catch (error) {
          console.warn("Error clearing PIN from SecureStore");
        }
      }

      // Clear PIN from AsyncStorage
      await AsyncStorage.removeItem(`${USER_PIN_PREFIX}${username}`);

      // Clear biometric authentication data
      await this.disableBiometricAuth(username);

      // Clear any profile data
      await AsyncStorage.removeItem(`profile_${username}`);

      // Clear the global encryption key if this is the only user
      // (This allows the app to restart fresh)
      try {
        if (this.isKeychainSupported) {
          await SecureStore.deleteItemAsync(ENCRYPTION_KEY_SERVICE);
        }
        await AsyncStorage.removeItem(FALLBACK_KEY_STORAGE);
        this.encryptionKey = null;
      } catch (error) {
        console.warn("Error clearing encryption keys");
      }

      // Reset account creation flag to allow new account creation
      await this.markAccountCreated(false);

      // Clear all cached data for this user
      const keysToRemove = [];
      for (const key of this.userEncryptionKeys.keys()) {
        if (key.startsWith(`${username}_`)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => this.userEncryptionKeys.delete(key));

      for (const key of this.cardCache.keys()) {
        if (key.startsWith(`${username}_`)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => {
        this.cardCache.delete(key);
        this.cacheTimestamps.delete(key);
      });

      return true;
    } catch (error) {
      console.error("Error clearing user data:", error);
      return false;
    }
  }

  // Check if keychain is available
  async isKeychainAvailable() {
    try {
      // Use our improved keychain support check
      return await this.checkKeychainSupport();
    } catch (error) {
      console.warn("Keychain not available:", error);
      return false;
    }
  }

  // Additional security: Verify data integrity
  async verifyDataIntegrity(username) {
    try {
      const encryptedCards = await AsyncStorage.getItem(
        `encrypted_cards_${username}`
      );
      if (!encryptedCards) return true;

      // Try to decrypt - if it fails, data might be corrupted
      const decryptedCards = this.decrypt(encryptedCards);
      return Array.isArray(decryptedCards);
    } catch (error) {
      console.error("Data integrity check failed:", error);
      return false;
    }
  }

  // Create encrypted backup that can be restored later (legacy method)
  async createEncryptedBackup(username, pin, backupData) {
    try {
      // Add integrity check and version info
      const backupPayload = {
        ...backupData,
        integrity: CryptoJS.SHA256(JSON.stringify(backupData.cards)).toString(),
        appVersion: "1.0.0",
      };

      // Encrypt with user-specific key
      const encrypted = this.encryptWithUserKey(backupPayload, username, pin);

      // Wrap in a backup container
      const backupContainer = {
        isCardAppBackup: true,
        version: "1.0",
        encrypted: encrypted,
      };

      return JSON.stringify(backupContainer);
    } catch (error) {
      console.error("Error creating encrypted backup:", error);
      throw new Error("Failed to create backup");
    }
  }

  // Create portable backup that can be imported by any user (no username/PIN dependency)
  async createPortableBackup(backupData) {
    try {
      console.log("Creating portable backup...");

      // Add integrity check and version info
      const backupPayload = {
        ...backupData,
        integrity: CryptoJS.SHA256(JSON.stringify(backupData.cards)).toString(),
        appVersion: "2.0.0", // Version 2.0 for portable backups
        isPortable: true,
      };

      // Create portable backup container (no encryption needed)
      const backupContainer = {
        isCardAppBackup: true,
        version: "2.0",
        isPortable: true,
        data: backupPayload,
      };

      console.log(
        `Portable backup created with ${backupData.cards.length} cards`
      );
      return JSON.stringify(backupContainer, null, 2); // Pretty formatted for readability
    } catch (error) {
      console.error("Error creating portable backup:", error);
      throw new Error("Failed to create portable backup");
    }
  }

  // Restore data from encrypted backup
  async restoreFromBackup(username, pin, backupContent) {
    try {
      console.log("Starting backup restoration process...");

      // Parse the backup file with better error handling
      let backupContainer;
      try {
        backupContainer = JSON.parse(backupContent);
      } catch (parseError) {
        console.error("Failed to parse backup file:", parseError);
        throw new Error("Invalid backup file format - not valid JSON");
      }

      // Verify it's a valid CardApp backup
      if (!backupContainer.isCardAppBackup) {
        console.error("Backup container missing isCardAppBackup flag");
        throw new Error("This is not a valid CardApp backup file");
      }

      // Check version compatibility
      if (!backupContainer.version || backupContainer.version !== "1.0") {
        console.error("Unsupported backup version:", backupContainer.version);
        throw new Error(
          "Unsupported backup version - please use a compatible backup file"
        );
      }

      if (!backupContainer.encrypted) {
        throw new Error("Backup file missing encrypted data");
      }

      console.log("Backup file validation passed, attempting decryption...");

      // Decrypt the backup data with enhanced error handling
      let decryptedData;
      try {
        decryptedData = this.decryptWithUserKey(
          backupContainer.encrypted,
          username,
          pin
        );
      } catch (decryptionError) {
        console.error("Decryption failed:", decryptionError);

        if (
          decryptionError.message.includes("Invalid PIN") ||
          decryptionError.message.includes("Malformed UTF-8") ||
          decryptionError.message.includes("corrupted data")
        ) {
          throw new Error(
            "Invalid PIN for this backup or corrupted backup file"
          );
        }

        throw new Error(`Failed to decrypt backup: ${decryptionError.message}`);
      }

      if (!decryptedData) {
        throw new Error("Decryption returned empty data");
      }

      console.log("Backup decrypted successfully, verifying data integrity...");

      // Verify integrity if available
      if (decryptedData.integrity && decryptedData.cards) {
        try {
          const currentIntegrity = CryptoJS.SHA256(
            JSON.stringify(decryptedData.cards)
          ).toString();
          if (currentIntegrity !== decryptedData.integrity) {
            console.error("Integrity check failed - checksums don't match");
            throw new Error(
              "Backup integrity check failed - data may be corrupted"
            );
          }
          console.log("Integrity check passed");
        } catch (integrityError) {
          console.error("Error during integrity check:", integrityError);
          throw new Error("Failed to verify backup integrity");
        }
      }

      // Validate cards data structure
      if (!decryptedData.cards || !Array.isArray(decryptedData.cards)) {
        console.error(
          "Invalid cards data structure:",
          typeof decryptedData.cards
        );
        throw new Error(
          "Invalid cards data in backup - expected array of cards"
        );
      }

      console.log(
        `Successfully restored ${decryptedData.cards.length} cards from backup`
      );

      return {
        cards: decryptedData.cards,
        metadata: {
          username: decryptedData.username || "Unknown",
          exportDate: decryptedData.exportDate || new Date().toISOString(),
          cardsCount: decryptedData.cardsCount || decryptedData.cards.length,
          appVersion: decryptedData.appVersion || "Unknown",
        },
      };
    } catch (error) {
      console.error("Error restoring from backup:", error);

      // Provide more specific error messages
      if (
        error.message.includes("Invalid PIN") ||
        error.message.includes("corrupted backup")
      ) {
        throw new Error(
          "Invalid PIN for this backup or the backup file is corrupted"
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

  // Restore data from portable backup (user-agnostic)
  async restoreFromPortableBackup(backupContent) {
    try {
      console.log("Starting portable backup restoration process...");

      // Parse the backup file with better error handling
      let backupContainer;
      try {
        backupContainer = JSON.parse(backupContent);
      } catch (parseError) {
        console.error("Failed to parse backup file:", parseError);
        throw new Error("Invalid backup file format - not valid JSON");
      }

      // Verify it's a valid CardApp backup
      if (!backupContainer.isCardAppBackup) {
        console.error("Backup container missing isCardAppBackup flag");
        throw new Error("This is not a valid CardApp backup file");
      }

      // Check if it's a legacy backup (requires PIN)
      if (backupContainer.version === "1.0" && !backupContainer.isPortable) {
        console.error("Legacy backup detected - requires original PIN");
        throw new Error(
          "This is a legacy backup that requires the original PIN. Please use a newer backup format."
        );
      }

      // Handle portable backups (version 2.0)
      if (backupContainer.version === "2.0" && backupContainer.isPortable) {
        console.log("Processing portable backup...");

        const backupData = backupContainer.data;

        if (!backupData) {
          throw new Error("Backup file missing data");
        }

        // Verify integrity if available
        if (backupData.integrity && backupData.cards) {
          try {
            const currentIntegrity = CryptoJS.SHA256(
              JSON.stringify(backupData.cards)
            ).toString();
            if (currentIntegrity !== backupData.integrity) {
              console.error("Integrity check failed - checksums don't match");
              throw new Error(
                "Backup integrity check failed - data may be corrupted"
              );
            }
            console.log("Integrity check passed");
          } catch (integrityError) {
            console.error("Error during integrity check:", integrityError);
            throw new Error("Failed to verify backup integrity");
          }
        }

        // Validate cards data structure
        if (!backupData.cards || !Array.isArray(backupData.cards)) {
          console.error(
            "Invalid cards data structure:",
            typeof backupData.cards
          );
          throw new Error(
            "Invalid cards data in backup - expected array of cards"
          );
        }

        console.log(
          `Successfully restored ${backupData.cards.length} cards from portable backup`
        );

        return {
          cards: backupData.cards,
          metadata: {
            exportDate: backupData.exportDate || new Date().toISOString(),
            cardsCount: backupData.cardsCount || backupData.cards.length,
            appVersion: backupData.appVersion || "2.0.0",
            isPortable: true,
          },
        };
      }

      // If we get here, it's an unsupported version
      throw new Error(`Unsupported backup version: ${backupContainer.version}`);
    } catch (error) {
      console.error("Error restoring from portable backup:", error);

      // Provide more specific error messages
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

  // Migrate from fallback storage to keychain when available
  async migrateToKeychain() {
    try {
      if (!this.encryptionKey) return false;

      // Check if keychain is now available
      const keychainAvailable = await this.checkKeychainSupport();

      if (keychainAvailable && !this.isKeychainSupported) {
        // Get key from AsyncStorage
        const fallbackKey = await AsyncStorage.getItem(FALLBACK_KEY_STORAGE);

        if (fallbackKey && fallbackKey === this.encryptionKey) {
          // Store in SecureStore
          await SecureStore.setItemAsync(
            ENCRYPTION_KEY_SERVICE,
            this.encryptionKey
          );

          // Remove from AsyncStorage
          await AsyncStorage.removeItem(FALLBACK_KEY_STORAGE);
          this.isKeychainSupported = true;

          console.log("Successfully migrated encryption key to keychain");
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error("Error migrating to keychain:", error);
      return false;
    }
  }

  // Security audit: Get last access time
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

  // Auto-lock functionality: Check if app should be locked
  async shouldAutoLock(username, timeoutMinutes = 5) {
    try {
      const lastAccess = await this.getLastAccessTime(username);
      if (!lastAccess) return false;

      const timeoutMs = timeoutMinutes * 60 * 1000;
      const timeSinceLastAccess = Date.now() - lastAccess.getTime();

      return timeSinceLastAccess > timeoutMs;
    } catch (error) {
      console.error("Error checking auto-lock:", error);
      return false;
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

      // Ensure keychain support is checked
      await this.checkKeychainSupport();

      // Store username for biometric authentication
      await AsyncStorage.setItem(BIOMETRIC_USERNAME_KEY, username);

      // Store PIN encrypted with a biometric-specific key in SecureStore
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
          // Fallback: Store encrypted PIN in AsyncStorage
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
        // Fallback: Store encrypted PIN in AsyncStorage if SecureStore not supported
        const encryptedPin = CryptoJS.AES.encrypt(
          pin,
          `${username}_${APP_SALT}`
        ).toString();
        await AsyncStorage.setItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`,
          encryptedPin
        );
      }

      // Mark biometric as enabled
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

      // Request biometric authentication
      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: "Use your biometric to access your cards",
        fallbackLabel: "Use PIN instead",
        cancelLabel: "Cancel",
        disableDeviceFallback: false,
      });

      if (!authResult.success) {
        throw new Error("Biometric authentication failed");
      }

      // Ensure keychain support is checked
      await this.checkKeychainSupport();

      // Try to retrieve PIN from SecureStore first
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

      // Fallback: Try to retrieve encrypted PIN from AsyncStorage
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
      console.error("Error authenticating with biometrics:", error);
      throw error;
    }
  }

  // Disable biometric authentication for a user
  async disableBiometricAuth(username) {
    try {
      // Remove biometric credentials from SecureStore
      if (this.isKeychainSupported) {
        try {
          await SecureStore.deleteItemAsync(
            `${BIOMETRIC_ENABLED_PREFIX}${username}`
          );
        } catch (error) {
          console.warn("Error removing biometric credentials from SecureStore");
        }
      }

      // Remove backup encrypted PIN from AsyncStorage
      try {
        await AsyncStorage.removeItem(
          `${BIOMETRIC_ENABLED_PREFIX}${username}_backup`
        );
      } catch (error) {
        console.warn("Error removing backup PIN from AsyncStorage");
      }

      // Remove biometric enabled flag
      await AsyncStorage.removeItem(`${BIOMETRIC_ENABLED_PREFIX}${username}`);

      // Clear biometric username if this was the only user
      const biometricUsername = await this.getBiometricUsername();
      if (biometricUsername === username) {
        await AsyncStorage.removeItem(BIOMETRIC_USERNAME_KEY);
      }

      return true;
    } catch (error) {
      console.error("Error disabling biometric authentication:", error);
      return false;
    }
  }

  // Request biometric permission (for initial setup)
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

      // Test biometric authentication to request permission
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

  // Check and repair biometric authentication setup
  async checkAndRepairBiometricSetup(username) {
    try {
      const isEnabled = await this.isBiometricEnabled(username);
      if (!isEnabled) {
        return { needsRepair: false, reason: "Biometric not enabled" };
      }

      // Check if SecureStore data exists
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

      // Check if backup data exists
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
