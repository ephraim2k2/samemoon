import { lazy } from 'react';
import { tttState } from '../lib/ttt';
import { memoryState } from '../lib/memory';
import { whotState } from '../lib/whot';

const TicTacToe = lazy(() => import('../components/TicTacToe'));
const MemoryGame = lazy(() => import('../components/MemoryGame'));
const WhotGame = lazy(() => import('../components/WhotGame'));
const LiesGame = lazy(() => import('../components/LiesGame'));
const DareGame = lazy(() => import('../components/DareGame'));
const UsTab = lazy(() => import('../components/UsTab'));

export const GAMES = [
  {
    id: 'whot',
    label: 'Whot',
    description: 'Classic Nigerian card game',
    Component: WhotGame,
    getBadgeCount: (session) => (session?.them && whotState(session).myTurn ? 1 : 0),
  },
  {
    id: 'ttt',
    label: 'X & O',
    description: 'Take turns on a 3×3 grid',
    Component: TicTacToe,
    getBadgeCount: (session) => (session?.them && tttState(session).myTurn ? 1 : 0),
  },
  {
    id: 'memory',
    label: 'Memory Match',
    description: 'Flip & match pairs together',
    Component: MemoryGame,
    getBadgeCount: (session) => (session?.them && memoryState(session).myTurn ? 1 : 0),
  },
  {
    id: 'lies',
    label: '2 Truths',
    description: 'Spot the lie in three clues',
    Component: LiesGame,
    getBadgeCount: (session) => {
      const theirSets = session?.them?.lies?.sets || [];
      const myGuesses = session?.me?.lies?.guesses || {};
      return theirSets.filter((s) => myGuesses[s.id] === undefined).length;
    },
  },
  {
    id: 'dare',
    label: 'Truth/Dare',
    description: 'Pick a prompt or send a dare',
    Component: DareGame,
    getBadgeCount: (session) => {
      if (!session?.them) return 0;
      const doneCount = (rec) => (rec.dare || []).filter((x) => x.kind !== 'ask' && x.done).length;
      const a = session.role === 'a' ? session.me : session.them;
      const b = session.role === 'a' ? session.them : session.me;
      return (doneCount(a) <= doneCount(b) ? 'a' : 'b') === session.role ? 1 : 0;
    },
  },
  {
    id: 'us',
    label: 'Us',
    description: 'Love notes, favorites & stats',
    Component: UsTab,
    getBadgeCount: (session) => {
      const theirNotes = (session?.them?.notes || []).filter((n) => n.kind !== 'opened');
      const openedIds = new Set(
        (session?.me?.notes || []).filter((n) => n.kind === 'opened').map((n) => n.targetId),
      );
      return theirNotes.filter((n) => !openedIds.has(n.id)).length;
    },
  },
];
