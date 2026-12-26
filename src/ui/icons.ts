// Line icons from Lucide (ISC licence, https://lucide.dev). Only the icons listed here are bundled.
import {
  Apple,
  ArrowLeft,
  Box,
  ChartColumn,
  ChevronRight,
  ChevronsUp,
  CirclePlus,
  Coins,
  createElement,
  Crown,
  TabletSmartphone,
  Dices,
  Download,
  Droplet,
  Flag,
  FlaskConical,
  Gem,
  RotateCwSquare,
  Heart,
  HeartHandshake,
  HeartPulse,
  History,
  Languages,
  Library,
  Maximize,
  Menu,
  Move,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Search,
  Sparkles,
  Star,
  Swords,
  Tornado,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
  Zap,
  type IconNode,
} from 'lucide';

/** One meaning, one icon: no icon is used for two different things. */
const ICONS = {
  menu: Menu,
  close: X,
  back: ArrowLeft,
  next: ChevronRight,
  undo: Undo2,
  history: History,
  tools: Dices,
  stats: ChartColumn,
  players: Users,
  addPlayer: UserPlus,
  removePlayer: UserMinus,
  revive: HeartPulse,
  restart: RotateCcw,
  newGame: CirclePlus,
  language: Languages,
  fullscreen: Maximize,
  orientation: RotateCwSquare,
  view: TabletSmartphone,
  edit: Pencil,
  add: Plus,
  remove: Trash2,
  move: Move,
  concede: Flag,
  win: Trophy,
  protect: Shield,
  death: Skull,
  life: Heart,
  coin: Coins,
  firstPlayer: Crown,
  export: Download,
  import: Upload,
  library: Library,
  // counters
  poison: FlaskConical,
  energy: Zap,
  experience: Star,
  favorite: Star,
  search: Search,
  loyalty: HeartHandshake,
  storm: Tornado,
  plus1: ChevronsUp,
  // tokens
  creature: Swords,
  treasure: Gem,
  food: Apple,
  blood: Droplet,
  artifact: Box,
  planeswalker: Sparkles,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 20, cls = ''): SVGElement {
  const svg = createElement(ICONS[name]);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ico');
  svg.dataset.icon = name;
  if (cls) svg.classList.add(...cls.split(/\s+/).filter(Boolean));
  return svg;
}

/** Icon for a built-in counter type, if it has one (mana counters use their colour letter instead). */
export function counterIcon(typeId: string): IconName | undefined {
  const map: Record<string, IconName> = {
    poison: 'poison',
    energy: 'energy',
    experience: 'experience',
    loyalty: 'loyalty',
    storm: 'storm',
    plus1: 'plus1',
  };
  return map[typeId];
}

/** Icon for a token by its built-in type, otherwise creature/artifact. */
export function tokenIcon(kind: 'creature' | 'artifact' | 'planeswalker', typeKey?: string): IconName {
  if (kind === 'planeswalker') return 'planeswalker';
  if (typeKey === 'tokenType.treasure') return 'treasure';
  if (typeKey === 'tokenType.food') return 'food';
  if (typeKey === 'tokenType.blood') return 'blood';
  return kind === 'creature' ? 'creature' : 'artifact';
}
