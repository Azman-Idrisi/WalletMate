import React from "react";
import { Modal, View, Text, Pressable, ActivityIndicator } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { TYPE } from "../constants/typography";

const SHEET = "#17172f";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.1)";
const MUTED = "#b6ccd7";
const ACCENT = "#00c851";
const DANGER = "#e5484d";

// Static style objects only: NativeWind drops function-form `style` when `className` is present,
// which is how these buttons previously lost their fills.
const ModalButton = ({ label, onPress, fill, ink = "#ffffff", icon, disabled, busy }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled, busy }}
    android_ripple={{ color: "rgba(255,255,255,0.12)" }}
    style={{
      flex: 1,
      height: 50,
      borderRadius: 25,
      overflow: "hidden",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: fill || SURFACE,
      borderWidth: fill ? 0 : 1,
      borderColor: HAIRLINE,
      opacity: disabled && !busy ? 0.5 : 1,
    }}
  >
    {busy ? (
      <ActivityIndicator size="small" color={ink} />
    ) : (
      icon && <MaterialCommunityIcons name={icon} size={18} color={ink} />
    )}
    <Text maxFontSizeMultiplier={1.3} style={{ ...TYPE.secondary, color: ink }}>
      {label}
    </Text>
  </Pressable>
);

const AppModal = ({
  visible,
  onClose,
  onCancel,
  onConfirm,
  title,
  description,
  cancelText = "Close",
  confirmText = "OK",
  destructive = false,
  icon,
  confirmIcon,
  confirmDisabled = false,
  busy = false,
  backdropDismiss = true,
  children,
}) => {
  const handleCancel = onCancel || onClose;
  const showConfirm = typeof onConfirm === "function";
  const tone = destructive ? DANGER : ACCENT;
  const badgeIcon = icon || (destructive ? "trash-can-outline" : null);
  // Never dismiss mid-action; otherwise backdrop and back button both mean the safe choice
  const dismiss = busy ? undefined : handleCancel;
  // Some modals open where the user's finger already is; a stray backdrop tap shouldn't answer them
  const backdropPress = backdropDismiss ? dismiss : undefined;

  return (
    <Modal
      transparent={true}
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <View className="flex-1 justify-center items-center px-6">
        <Pressable
          onPress={backdropPress}
          accessible={false}
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "rgba(5,5,20,0.78)" }}
        />
        <View
          accessibilityViewIsModal
          className="w-full rounded-3xl"
          style={{
            maxWidth: 360,
            padding: 24,
            backgroundColor: SHEET,
            borderColor: HAIRLINE,
            borderWidth: 1,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 18 },
            shadowOpacity: 0.5,
            shadowRadius: 30,
            elevation: 16,
          }}
        >
          {badgeIcon && (
            <View
              className="self-center items-center justify-center rounded-full mb-4"
              style={{
                width: 56,
                height: 56,
                backgroundColor: destructive ? "rgba(229,72,77,0.14)" : "rgba(0,200,81,0.12)",
                borderWidth: 1,
                borderColor: destructive ? "rgba(229,72,77,0.32)" : "rgba(0,200,81,0.28)",
              }}
            >
              <MaterialCommunityIcons name={badgeIcon} size={26} color={tone} />
            </View>
          )}

          {title ? (
            <Text
              className="text-center"
              maxFontSizeMultiplier={1.4}
              accessibilityRole="header"
              style={{ ...TYPE.modalTitle, color: "#ffffff" }}
            >
              {title}
            </Text>
          ) : null}

          {description ? (
            <Text
              className="text-center mt-2"
              maxFontSizeMultiplier={1.4}
              style={{ ...TYPE.body, color: MUTED }}
            >
              {description}
            </Text>
          ) : null}

          {children ? <View className="mt-5">{children}</View> : null}

          <View className="flex-row mt-6" style={{ gap: 12 }}>
            <ModalButton
              label={showConfirm ? cancelText || "Cancel" : cancelText}
              onPress={handleCancel}
              disabled={busy}
            />
            {showConfirm && (
              <ModalButton
                label={confirmText}
                onPress={onConfirm}
                fill={tone}
                ink={destructive ? "#ffffff" : "#04210e"}
                icon={confirmIcon !== undefined ? confirmIcon : destructive ? "trash-can-outline" : undefined}
                disabled={busy || confirmDisabled}
                busy={busy}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppModal;
