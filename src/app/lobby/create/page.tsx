'use client';

import { MatchSetupScreen } from '@/components/screens/MatchSetupScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><MatchSetupScreen mode="create" /></RequireProfile>;
}
