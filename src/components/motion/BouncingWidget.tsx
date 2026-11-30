import React, { useState } from 'react';
import { Animated, Pressable, StyleProp, ViewStyle } from 'react-native';

interface BouncingWidgetProps {
  children: React.ReactNode;
  onTap?: (() => void) | null;
  scaleFactor?: number;
  durationMs?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export function BouncingWidget({
  children,
  onTap,
  scaleFactor = 0.97,
  durationMs = 100,
  style,
  accessibilityLabel,
  testID,
}: BouncingWidgetProps) {
  const [scale] = useState(() => new Animated.Value(1));

  const animateTo = (toValue: number) => {
    Animated.timing(scale, {
      toValue,
      duration: durationMs,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      onPress={onTap ?? undefined}
      disabled={!onTap}
      onPressIn={() => {
        if (onTap) animateTo(scaleFactor);
      }}
      onPressOut={() => {
        if (onTap) animateTo(1);
      }}
      accessibilityRole={onTap ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[{ minHeight: 48 }, style]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </Pressable>
  );
}
