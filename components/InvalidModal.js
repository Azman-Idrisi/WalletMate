import React from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { TYPE } from "../constants/typography";

const SHEET = "#17172f";
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";

const ModalButton = ({ label, onPress, fill, ink = "#ffffff" }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    className="flex-1 rounded-full items-center justify-center"
    style={({ pressed }) => ({
      height: 48,
      backgroundColor: fill || SURFACE,
      borderWidth: fill ? 0 : 1,
      borderColor: HAIRLINE,
      opacity: pressed ? 0.85 : 1,
    })}
  >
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
}) => {
  const handleCancel = onCancel || onClose;
  const showConfirm = typeof onConfirm === "function";

  return (
    <Modal
      transparent={true}
      visible={visible}
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View
        className="flex-1 justify-center items-center px-6"
        style={{ backgroundColor: "rgba(5,5,20,0.75)" }}
      >
        <View
          className="w-full rounded-3xl p-6"
          style={{
            maxWidth: 360,
            backgroundColor: SHEET,
            borderColor: HAIRLINE,
            borderWidth: 1,
          }}
        >
          {title ? (
            <Text
              className="text-center mb-2"
              maxFontSizeMultiplier={1.4}
              style={{ ...TYPE.modalTitle, color: "#ffffff" }}
            >
              {title}
            </Text>
          ) : null}

          {description ? (
            <Text
              className="text-center mb-6"
              maxFontSizeMultiplier={1.4}
              style={{ ...TYPE.body, color: MUTED }}
            >
              {description}
            </Text>
          ) : null}

          <View className="flex-row gap-3">
            <ModalButton label={showConfirm ? cancelText || "Cancel" : cancelText} onPress={handleCancel} />
            {showConfirm && (
              <ModalButton
                label={confirmText}
                onPress={onConfirm}
                fill={destructive ? "#e5484d" : "#00c851"}
                ink={destructive ? "#ffffff" : "#04210e"}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppModal;
