import { Text, View, Image, TouchableOpacity } from "react-native";
import React, { useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";

const Welcome = ({ username, navigation, userPin }) => {
  const [profileImage, setProfileImage] = useState(null);

  const loadProfileImage = async () => {
    try {
      const savedProfile = await AsyncStorage.getItem(`profile_${username}`);
      if (savedProfile) {
        const parsedProfile = JSON.parse(savedProfile);
        if (parsedProfile.profileImage) {
          setProfileImage(parsedProfile.profileImage);
        }
      }
    } catch (error) {
      // Error loading profile image
    }
  };

  useEffect(() => {
    loadProfileImage();
  }, [username]);

  // Refresh profile image when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      loadProfileImage();
    }, [username])
  );

  return (
    <View className="flex-row items-center justify-between mt-14">
      <View className="flex-col items-left justify-between ml-8 mt-3">
        <Text className="text-white text-[15px] font-poppins mb-[-5px]">
          Welcome Back
        </Text>
        <Text className="text-white text-[23px] font-poppins-bold">
          {username}
        </Text>
      </View>

      <View className="flex-row items-center mr-8">
        {/* Profile Image */}
        <TouchableOpacity
          onPress={() =>
            navigation.navigate("Profile", {
              username: username,
              userPin: userPin,
            })
          }
        >
          <Image
            source={
              profileImage
                ? { uri: profileImage }
                : require("../assets/front.png")
            }
            className="w-[55px] h-[55px] rounded-full"
            style={{ resizeMode: "cover" }}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default Welcome;
