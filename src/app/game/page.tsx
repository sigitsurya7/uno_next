'use client';

import { GameScreen } from '@/components/game/GameScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><GameScreen /></RequireProfile>;
}
