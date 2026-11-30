import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ChallengeDetailView } from '../../src/components/ChallengeDetailView';

export default function ChallengeDynamicRoute() {
  const params = useLocalSearchParams<{ id?: string }>();
  const challengeId = typeof params.id === 'string' ? params.id : '';
  return <ChallengeDetailView challengeId={challengeId} />;
}
