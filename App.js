import "react-native-get-random-values";
import React from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { Roboto_400Regular, Roboto_700Bold } from "@expo-google-fonts/roboto";
import {
  RobotoMono_400Regular,
  RobotoMono_700Bold,
} from "@expo-google-fonts/roboto-mono";
import { Rubik_400Regular, Rubik_700Bold } from "@expo-google-fonts/rubik";

import "./global.css";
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
    "Poppins-Bold": Poppins_700Bold,
    "Roboto-Regular": Roboto_400Regular,
    "Roboto-Bold": Roboto_700Bold,
    "RobotoMono-Regular": RobotoMono_400Regular,
    "RobotoMono-Bold": RobotoMono_700Bold,
    "Rubik-Regular": Rubik_400Regular,
    "Rubik-Bold": Rubik_700Bold,
  });

  if (!fontsLoaded) {
    return <View className="flex-1 bg-[#101026]" />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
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
    </GestureHandlerRootView>
  );
}
