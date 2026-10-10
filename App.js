import "react-native-get-random-values";
import "./global.css";
import React from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { Roboto_400Regular, Roboto_700Bold } from "@expo-google-fonts/roboto";
// Card screens type system (constants/typography.js): Sora for UI, Geist Mono for card data
import {
  Sora_400Regular,
  Sora_500Medium,
  Sora_600SemiBold,
} from "@expo-google-fonts/sora";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono";

import LoginScreen from "./components/Login";
import AddCard from "./components/AddCard";
import Home from "./components/Home";
import Profile from "./components/Profile";
import SecuritySettings from "./components/SecuritySettings";

const Stack = createNativeStackNavigator();

export default function App() {
  const [fontsLoaded] = useFonts({
    "Poppins-Regular": Poppins_400Regular,
    "Poppins-Medium": Poppins_500Medium,
    "Poppins-SemiBold": Poppins_600SemiBold,
    "Poppins-Bold": Poppins_700Bold,
    "Roboto-Regular": Roboto_400Regular,
    "Roboto-Bold": Roboto_700Bold,
    "Sora-Regular": Sora_400Regular,
    "Sora-Medium": Sora_500Medium,
    "Sora-SemiBold": Sora_600SemiBold,
    "GeistMono-Medium": GeistMono_500Medium,
  });

  if (!fontsLoaded) {
    return <View className="flex-1 bg-[#101026]" />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="light" />
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "#101026" },
            animation: "slide_from_right",
            animationEnabled: true,
            presentation: "card",
          }}
        >
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ gestureEnabled: false }}
          />
          <Stack.Screen
            name="Home"
            component={Home}
            options={{ gestureEnabled: true }}
          />
          <Stack.Screen
            name="AddCard"
            component={AddCard}
            options={{ gestureEnabled: false }}
          />
          <Stack.Screen
            name="Profile"
            component={Profile}
            options={{ gestureEnabled: false }}
          />
          <Stack.Screen
            name="SecuritySettings"
            component={SecuritySettings}
            options={{ gestureEnabled: false }}
          />
        </Stack.Navigator>
      </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
