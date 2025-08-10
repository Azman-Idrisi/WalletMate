import React from "react";
import { Modal, View, Text, TouchableOpacity } from "react-native";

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
        className="flex-1 justify-center items-center"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      >
        <View
          className="bg-[#2a2a2a] rounded-2xl px-6 py-5"
          style={{
            width: "80%",
            maxWidth: 320,
            borderColor: "rgba(255,255,255,0.2)",
            borderWidth: 1,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 10,
            elevation: 6,
          }}
        >
          {title ? (
            <Text className="text-white text-center text-base font-poppins-bold mb-2">
              {title}
            </Text>
          ) : null}

          {description ? (
            <Text className="text-[#b6ccd7] text-center text-sm font-poppins mb-4">
              {description}
            </Text>
          ) : null}

          {showConfirm ? (
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={handleCancel}
                className="bg-[#3b3b3b] rounded-full py-2 flex-1"
              >
                <Text className="text-white text-center font-poppins">
                  {cancelText || "Cancel"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onConfirm}
                className={`${destructive ? "bg-[#e74c3c]" : "bg-[#304c71]"} rounded-full py-2 flex-1`}
              >
                <Text className="text-white text-center font-poppins">
                  {confirmText}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={handleCancel}
              className="bg-[#3b3b3b] rounded-full py-2"
            >
              <Text className="text-white text-center font-poppins">
                {cancelText}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

export default AppModal;
