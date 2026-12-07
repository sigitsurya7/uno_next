'use client';

import { JoinLobbyScreen } from '@/components/screens/JoinLobbyScreen';
import { RequireProfile } from '@/components/screens/RequireProfile';

export default function Page() {
  return <RequireProfile><JoinLobbyScreen /></RequireProfile>;
}
