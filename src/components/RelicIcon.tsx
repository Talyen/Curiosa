import {
  Amphora,
  Bone,
  Copy,
  Egg,
  Feather,
  Pin,
  Scale,
  Stamp,
  BookOpen,
  Search,
  Sun,
  Wind,
  Coins,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Hammer,
  Hourglass,
  Leaf,
  Shield,
  Snowflake,
  Spade,
  Sparkles,
  Swords,
  Trophy,
  VenetianMask,
  Wand2,
  CircleDot,
} from 'lucide-react';

export function RelicIcon({ name, size = 18 }: { name: string; size?: number }) {
  switch (name) {
    case 'flame':
      return <Flame size={size} />;
    case 'snowflake':
      return <Snowflake size={size} />;
    case 'leaf':
      return <Leaf size={size} />;
    case 'sparkles':
      return <Sparkles size={size} />;
    case 'crown':
      return <Crown size={size} />;
    case 'shield':
      return <Shield size={size} />;
    case 'swords':
      return <Swords size={size} />;
    case 'compass':
      return <Compass size={size} />;
    case 'goblet':
      return <Trophy size={size} />;
    case 'gem':
      return <Gem size={size} />;
    case 'flask':
      return <FlaskConical size={size} />;
    case 'hourglass':
      return <Hourglass size={size} />;
    case 'coins':
      return <Coins size={size} />;
    case 'ring':
      return <CircleDot size={size} />;
    case 'hammer':
      return <Hammer size={size} />;
    case 'wand':
      return <Wand2 size={size} />;
    case 'book':
      return <BookOpen size={size} />;
    case 'wind':
      return <Wind size={size} />;
    case 'sun':
      return <Sun size={size} />;
    case 'bone':
      return <Bone size={size} />;
    case 'loupe':
      return <Search size={size} />;
    case 'stamp':
      return <Stamp size={size} />;
    case 'pin':
      return <Pin size={size} />;
    case 'scale':
      return <Scale size={size} />;
    case 'mask':
      return <VenetianMask size={size} />;
    case 'spade':
      return <Spade size={size} />;
    case 'censer':
      return <Amphora size={size} />;
    case 'feather':
      return <Feather size={size} />;
    case 'copy':
      return <Copy size={size} />;
    case 'egg':
      return <Egg size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}
