# 🔐 Card App - Secure Digital Wallet

A modern, secure React Native mobile application for storing and managing payment card information with advanced encryption and biometric authentication.

![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-1B1F23?style=for-the-badge&logo=expo&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)

## ✨ Features

### 🔒 Security First

- **AES-256 Encryption** - Military-grade encryption for all card data
- **Biometric Authentication** - Fingerprint and Face ID support
- **PIN Protection** - Secure PIN-based authentication
- **Secure Storage** - Data stored locally using iOS Keychain and Android Keystore
- **Data Integrity Verification** - Built-in corruption detection
- **Auto-lock** - Automatic session timeout for enhanced security

### 💳 Card Management

- **Multi-Card Support** - Store unlimited payment cards
- **Brand Recognition** - Automatic detection for 15+ card brands
- **Visual Card Display** - Beautiful, customizable card designs
- **Easy Edit/Delete** - Swipe gestures for quick card management
- **Search Functionality** - Quickly find specific cards
- **Copy Protection** - Secure clipboard operations

### 🎨 User Experience

- **Modern UI** - Clean, intuitive interface with TailwindCSS
- **Dark Theme** - Elegant dark mode design
- **Smooth Animations** - Fluid transitions and interactions
- **Gesture Controls** - Swipe to delete and navigate
- **Responsive Design** - Optimized for all screen sizes
- **Custom Fonts** - Professional typography with Poppins, Roboto, and Rubik

### 🌐 Supported Card Brands

- Visa
- Mastercard
- American Express
- Discover
- UnionPay
- JCB
- Maestro
- Diners Club
- RuPay
- Mir
- Alipay
- PayPal
- Elo
- Hiper
- Hipercard

## 🚀 Quick Start

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Expo CLI
- iOS Simulator or Android Emulator

### Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/your-username/cardApp.git
   cd cardApp
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Start the development server**

   ```bash
   npm start
   ```

4. **Run on your device**
   - Scan the QR code with Expo Go app
   - Or press `i` for iOS simulator
   - Or press `a` for Android emulator

## 📱 Usage

### First Time Setup

1. Launch the app and create a username
2. Set up a secure 4-6 digit PIN
3. Enable biometric authentication (optional)
4. Start adding your cards

### Adding Cards

1. Tap the "+" button on the home screen
2. Enter card details (number, name, expiry, CVV)
3. Choose a card color and brand
4. Save securely with encryption

### Managing Cards

- **View**: Tap any card to see details
- **Edit**: Long press a card and select edit
- **Delete**: Swipe left on a card
- **Search**: Use the search bar to find specific cards
- **Copy**: Tap card number to copy (with security confirmation)

### Security Settings

- Access via Profile → Security Settings
- View encryption status
- Verify data integrity
- Manage biometric authentication
- Clear all data securely

## 🏗️ Architecture

### Project Structure

```
cardApp/
├── components/           # React components
│   ├── Login.js         # Authentication screen
│   ├── Home.js          # Main card display
│   ├── AddCard.js       # Card creation/editing
│   ├── Profile.js       # User profile
│   ├── SecuritySettings.js  # Security management
│   ├── Welcome.js       # Welcome component
│   └── InvalidModal.js  # Error modals
├── utils/
│   └── SecureStorage.js # Security and encryption layer
├── assets/              # Images and icons
│   └── brandIcons/      # Card brand logos
├── App.js              # Main application component
└── package.json        # Dependencies and scripts
```

### Security Implementation

- **Encryption**: AES-256 with PBKDF2 key derivation
- **Key Storage**: iOS Keychain / Android Keystore
- **Authentication**: PIN + optional biometrics
- **Data Validation**: Integrity checks and corruption detection
- **Memory Security**: Automatic cache clearing and secure disposal

## 🔧 Technologies Used

### Core Framework

- **React Native** - Cross-platform mobile development
- **Expo** - Development platform and runtime
- **React Navigation** - Navigation library

### Security & Storage

- **react-native-keychain** - Secure credential storage
- **crypto-js** - Cryptographic functions
- **expo-local-authentication** - Biometric authentication
- **@react-native-async-storage/async-storage** - Local data storage

### UI & Styling

- **NativeWind** - TailwindCSS for React Native
- **react-native-svg** - Vector graphics
- **expo-blur** - Blur effects
- **react-native-reanimated** - Advanced animations

### Fonts

- **Poppins** - Primary UI font
- **Roboto** - Secondary font
- **Roboto Mono** - Monospace font
- **Rubik** - Accent font

## 🛡️ Security Features

### Encryption Details

- **Algorithm**: AES-256-CBC
- **Key Derivation**: PBKDF2 with 1000 iterations
- **Salt**: Application-specific salt for additional security
- **Storage**: Encrypted data in AsyncStorage, keys in secure hardware

### Authentication Methods

- **PIN Authentication**: Hashed with SHA-256
- **Biometric Authentication**: Hardware-backed on supported devices
- **Session Management**: Automatic timeout and re-authentication

### Data Protection

- **Local Only**: No cloud storage or network transmission
- **Integrity Checks**: Data corruption detection
- **Secure Deletion**: Cryptographic key destruction for data removal
- **Migration Protection**: Automatic upgrade from legacy storage

## 📋 Scripts

```bash
# Development
npm start              # Start Expo development server
npm run android        # Run on Android emulator
npm run ios           # Run on iOS simulator
npm run web           # Run in web browser

# Build
npm run build         # Export production build
```

## 🔐 Security Considerations

### What This App Protects Against

✅ Unauthorized device access  
✅ Data exposure through backups  
✅ File system access  
✅ Memory dumps  
✅ Data corruption

### Limitations

⚠️ Requires functional device keychain/keystore  
⚠️ Security depends on device lock screen  
⚠️ No protection against advanced device forensics  
⚠️ Data accessible when app is running and device unlocked

### Best Practices

- Enable device lock screen with PIN/biometrics
- Keep the app updated
- Regularly verify data integrity through Security Settings
- Use strong, unique PINs

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes, please open an issue first to discuss what you would like to change.

### Development Guidelines

1. Follow existing code style and conventions
2. Add comments for complex logic
3. Test on both iOS and Android
4. Ensure security features work correctly
5. Update documentation as needed

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🔗 Links

- [Security Documentation](SECURITY.md)
- [Issue Tracker](https://github.com/your-username/cardApp/issues)
- [Pull Requests](https://github.com/your-username/cardApp/pulls)

## 👤 Author

**Idrees**

## 🙏 Acknowledgments

- Expo team for the excellent development platform
- React Native community for the robust framework
- All contributors to the open-source libraries used

---

⚡ **Built with security and user experience in mind** ⚡

_For security-related questions or concerns, please see our [Security Policy](SECURITY.md)_
