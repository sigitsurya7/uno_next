'use client';

import { EntryScreen } from '@/components/screens/EntryScreen';
import { useNav } from '@/hooks/useNav';

export default function Page() {
  const nav = useNav();
  return <EntryScreen onDone={() => nav('/')} />;
}
