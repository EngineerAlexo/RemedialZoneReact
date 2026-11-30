import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';

interface StaggeredListItemProps {
  index: number;
  children: React.ReactNode;
  durationMs?: number;
}

export function StaggeredListItem({ index, children, durationMs = 375 }: StaggeredListItemProps) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(25));

  useEffect(() => {
    const delay = Math.min(index * 45, 360);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: durationMs,
        delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: durationMs,
        delay,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [index, durationMs, opacity, translateY]);

  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}
