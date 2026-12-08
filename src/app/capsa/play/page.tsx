'use client';

import { CapsaGameScreen } from '@/components/capsa/CapsaGameScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><CapsaGameScreen /></RequireProfile>;
}
