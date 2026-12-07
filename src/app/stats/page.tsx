'use client';

import { StatsScreen } from '@/components/screens/StatsScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><StatsScreen /></RequireProfile>;
}
