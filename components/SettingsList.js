import React from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { TYPE } from "../constants/typography";

// Grouped settings list shared by Profile and Security Settings (Material 3 list grouping)
const SURFACE = "rgba(255,255,255,0.05)";
const HAIRLINE = "rgba(255,255,255,0.08)";
const TILE = "rgba(255,255,255,0.06)";
const MUTED = "#b6ccd7";
const PLACEHOLDER = "#8797ab";
const DANGER = "#e5484d";

const ROW_TILE = 40;
const ROW_PAD = 16;
const ROW_GAP = 14;

export const SectionLabel = ({ children }) => (
  <Text
    maxFontSizeMultiplier={1.3}
    accessibilityRole="header"
    style={{ ...TYPE.label, color: MUTED, marginLeft: 4, marginBottom: 10 }}
  >
    {children}
  </Text>
);

// One rounded group; children are split by hairlines inset to the text column
export const Group = ({ children }) => {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View
      style={{
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: SURFACE,
        borderWidth: 1,
        borderColor: HAIRLINE,
      }}
    >
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <View
              style={{
                height: 1,
                backgroundColor: HAIRLINE,
                marginLeft: ROW_PAD + ROW_TILE + ROW_GAP,
              }}
            />
          )}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
};

// Static style only: NativeWind drops function-form `style` next to className.
// `trailing` replaces the chevron (a switch, a status); `expanded` turns the chevron into a disclosure.
export const Row = ({
  icon,
  iconColor,
  title,
  subtitle,
  onPress,
  busy,
  danger,
  disabled,
  trailing,
  expanded,
  accessibilityRole = "button",
  accessibilityState,
}) => {
  const ink = danger ? DANGER : "#ffffff";
  const disclosure = expanded !== undefined;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{
        busy: !!busy,
        disabled: !!disabled,
        ...(disclosure ? { expanded } : null),
        ...accessibilityState,
      }}
      android_ripple={{ color: "rgba(255,255,255,0.08)" }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 68,
        paddingHorizontal: ROW_PAD,
        paddingVertical: 12,
        gap: ROW_GAP,
      }}
    >
      <View
        style={{
          width: ROW_TILE,
          height: ROW_TILE,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: danger ? "rgba(229,72,77,0.12)" : TILE,
        }}
      >
        <MaterialCommunityIcons name={icon} size={20} color={iconColor || ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.secondary, color: ink }}>
          {title}
        </Text>
        {subtitle ? (
          <Text maxFontSizeMultiplier={1.4} style={{ ...TYPE.caption, color: MUTED, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {busy ? (
        <ActivityIndicator size="small" color={MUTED} />
      ) : trailing !== undefined ? (
        trailing
      ) : danger ? null : (
        <MaterialCommunityIcons
          name={disclosure ? (expanded ? "chevron-up" : "chevron-down") : "chevron-right"}
          size={22}
          color={PLACEHOLDER}
        />
      )}
    </Pressable>
  );
};
