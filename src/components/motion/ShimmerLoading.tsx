import React, { useEffect, useState } from 'react';
import { Animated, DimensionValue, StyleSheet, View, ViewStyle } from 'react-native';
import { useAppTheme } from '../../providers/ThemeProvider';
import { AppRadius, AppSpacing } from '../../theme/appTheme';

interface ShimmerBoxProps {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function ShimmerBox({ width, height, borderRadius = AppRadius.md, style }: ShimmerBoxProps) {
  const { isDark } = useAppTheme();
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const baseColor = isDark ? '#1E293B' : '#E2E8F0';

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: baseColor,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function ShimmerListCard() {
  const { isDark } = useAppTheme();
  const cardBg = isDark ? 'rgba(30, 41, 59, 0.5)' : 'rgba(226, 232, 240, 0.5)';
  const blockBg = isDark ? '#1E293B' : '#E2E8F0';

  return (
    <View style={[styles.card, { backgroundColor: cardBg }]}>
      <ShimmerBox width={50} height={50} borderRadius={AppRadius.md} />
      <View style={styles.textCol}>
        <ShimmerBox
          width="100%"
          height={16}
          borderRadius={AppRadius.sm}
          style={{ backgroundColor: blockBg }}
        />
        <View style={{ height: AppSpacing.sm }} />
        <ShimmerBox
          width={120}
          height={12}
          borderRadius={AppRadius.sm}
          style={{ backgroundColor: blockBg }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
    borderRadius: AppRadius.lg,
  },
  textCol: {
    flex: 1,
    marginLeft: AppSpacing.md,
  },
});
