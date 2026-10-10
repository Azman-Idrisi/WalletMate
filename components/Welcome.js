import { Text, View, Image, Pressable } from "react-native";
import React, { useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { TYPE } from "../constants/typography";

const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const MUTED = "#b6ccd7";

const greetingFor = (hour) => {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

const Welcome = ({ username, navigation, userPin, onAddCard }) => {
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
    <View className="flex-row items-center justify-between px-5 pt-4">
      <View className="flex-1 mr-4">
        <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.body, color: MUTED }}>
          {greetingFor(new Date().getHours())}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
          accessibilityRole="header"
          style={{ ...TYPE.title, color: "#ffffff" }}
        >
          {username}
        </Text>
      </View>

      <View className="flex-row items-center gap-3">
        {onAddCard && (
          <Pressable
            onPress={onAddCard}
            accessibilityRole="button"
            accessibilityLabel="Add a card"
            hitSlop={6}
            android_ripple={{ color: "rgba(255,255,255,0.12)" }}
            // Static style, no className: NativeWind drops function-form style next to className
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: SURFACE,
              borderWidth: 1,
              borderColor: HAIRLINE,
            }}
          >
            <MaterialCommunityIcons name="plus" size={22} color="#ffffff" />
          </Pressable>
        )}
        <Pressable
          onPress={() =>
            navigation.navigate("Profile", {
              username: username,
              userPin: userPin,
            })
          }
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          hitSlop={6}
          className="rounded-full"
          style={{ padding: 2, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" }}
        >
          <Image
            source={
              profileImage
                ? { uri: profileImage }
                : require("../assets/front.png")
            }
            className="rounded-full"
            style={{ width: 40, height: 40, resizeMode: "cover" }}
          />
        </Pressable>
      </View>
    </View>
  );
};

export default Welcome;
