'use client';

import { CapsaSetupScreen } from '@/components/capsa/CapsaSetupScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><CapsaSetupScreen /></RequireProfile>;
}
