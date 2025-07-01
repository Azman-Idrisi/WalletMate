import React from "react";
import { Modal, View, Text, TouchableOpacity } from "react-native";

const InvalidCardModal = ({ visible, onClose }) => {
  return (
    <Modal
      transparent={true}
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 justify-center items-center"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      >
        <View
          className="bg-[#2a2a2a] rounded-2xl px-6 py-5"
          style={{
            width: "80%",
            maxWidth: 300,
            borderColor: "rgba(255,255,255,0.2)",
            borderWidth: 1,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 10,
            elevation: 6,
          }}
        >
          <Text className="text-white text-center text-base font-poppins-bold mb-4">
            Please enter a valid card number
          </Text>
          <TouchableOpacity
            onPress={onClose}
            className="bg-[#3b3b3b] rounded-full py-2"
          >
            <Text className="text-white text-center font-poppins">Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

export default InvalidCardModal;
