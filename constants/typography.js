// Type roles for card screens: Sora for UI text, Geist Mono for card data.
// Screens ask for a role, never a font, so the system can change in one place.
export const TYPE = {
  title: { fontFamily: "Sora-SemiBold", fontSize: 22, letterSpacing: -0.6, lineHeight: 28 },
  modalTitle: { fontFamily: "Sora-SemiBold", fontSize: 18, letterSpacing: -0.4 },
  heading: { fontFamily: "Sora-SemiBold", fontSize: 17, letterSpacing: -0.3, lineHeight: 22 },
  body: { fontFamily: "Sora-Regular", fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: "Sora-Regular", fontSize: 13, lineHeight: 18 },
  action: { fontFamily: "Sora-Medium", fontSize: 12, letterSpacing: 0.1 },
  label: {
    fontFamily: "Sora-Medium",
    fontSize: 11,
    letterSpacing: 1.3,
    lineHeight: 16,
    textTransform: "uppercase",
  },
  input: { fontFamily: "Sora-Regular", fontSize: 16, letterSpacing: -0.1 },
  dataInput: { fontFamily: "GeistMono-Medium", fontSize: 17, letterSpacing: 1 },
  helper: { fontFamily: "Sora-Regular", fontSize: 12, lineHeight: 17 },
  cardNumber: { fontFamily: "GeistMono-Medium", letterSpacing: 2.2 },
  cardMicro: { fontFamily: "Sora-SemiBold", fontSize: 9.5, letterSpacing: 1.6 },
  cardValue: { fontFamily: "GeistMono-Medium", fontSize: 14, letterSpacing: 1.2 },
  button: { fontFamily: "Sora-SemiBold", fontSize: 16, letterSpacing: 0.4 },
  secondary: { fontFamily: "Sora-Medium", fontSize: 15 },
  keypad: { fontFamily: "Sora-Regular", fontSize: 28, letterSpacing: -0.5 },
};

// Card-face text sits on unknown colors and images; a soft shadow keeps it legible on all of them
export const CARD_INK = {
  color: "#ffffff",
  textShadowColor: "rgba(0,0,0,0.25)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 2,
};
export const CARD_MICRO = { ...TYPE.cardMicro, color: "rgba(255,255,255,0.72)" };
