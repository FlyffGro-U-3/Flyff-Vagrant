import { useId } from 'react';
import { ArrowBigDown, ArrowDownToLine, ArrowRight, ArrowUpRight, Axe, Bird, BowArrow, Crosshair, Droplet, Flame, HandFist, HeartPulse, Mountain, MountainSnow, Shield, ShieldOff, Skull, Snowflake, Sparkles, Sword, Swords, Tornado, WandSparkles, Waves, Zap, Orbit, Bomb, CircleDot, CloudLightning, Diamond, EyeOff, Fish, Leaf, MoveUpRight, Target, Triangle, Wind } from 'lucide-react';
import { skillPresentation } from '../data/muSkillsAndClasses';
import type { HeroClass, SkillDef } from '../types/game';

// Motifs follow the published class catalogue, not a shared slot number.
const motifs = {
  DK:[Sword,Orbit,Swords,Axe,Shield,ArrowBigDown,Sparkles,Swords,ShieldOff,EyeOff,Bird,Flame],
  DW:[Bomb,Skull,Flame,Mountain,Diamond,Orbit,Snowflake,Diamond,Shield,Zap,Mountain,Tornado],
  ELF:[BowArrow,ArrowRight,Crosshair,Snowflake,HeartPulse,ArrowDownToLine,MoveUpRight,Flame,Target,Leaf,EyeOff,BowArrow],
  DL:[HandFist,HandFist,Bomb,CloudLightning,Swords,Triangle,HeartPulse,Axe,Waves,Droplet,Wind,Zap],
  MG:[WandSparkles,Flame,Swords,CloudLightning,Waves,Bird,Fish,Zap,Mountain,Wind,Flame,MountainSnow],
} satisfies Record<HeroClass,readonly typeof Sword[]>;
const manaMotif = { 'Mental Sign':Diamond, 'Heal Rain':HeartPulse, 'Beef Up':HandFist,
  'Water Master':Waves, 'Fire Master':Flame, 'Berserk':Flame } as Record<string,typeof Sword>;
const supportMotif = {heal:HeartPulse,guard:Shield,magic:Droplet,haste:ArrowUpRight,attack:Swords};
const classMotif = {DK:Sword,DW:WandSparkles,ELF:BowArrow,DL:Axe,MG:Swords};

export function PowerArtwork({heroClass, skill, className = ''}:{heroClass:HeroClass;skill:SkillDef;className?:string}) {
  const id = useId();
  const {slot,ranged} = skillPresentation(heroClass,skill);
  const Mark = skill.support ? manaMotif[skill.name] ?? supportMotif[skill.support] : motifs[heroClass][slot] ?? CircleDot;
  const Accent = classMotif[heroClass];
  const color = skill.colorHex;
  return <span aria-hidden="true" className={`power-art ${className}`} style={{color}}>
    <svg viewBox="0 0 96 96" preserveAspectRatio="xMidYMid slice" className="power-backdrop" focusable="false">
      <defs>
        <radialGradient id={id}>
          <stop stopColor={color} stopOpacity=".56"/><stop offset=".65" stopColor={color} stopOpacity=".18"/><stop offset="1" stopColor="#0c1021" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <rect width="96" height="96" rx="8" fill="#10172b"/>
      <rect width="96" height="96" fill={`url(#${id})`}/>
      <g transform={`rotate(${slot*11} 48 48)`} fill="none" stroke={color}>
        <path opacity=".45" d="M48 8 88 48 48 88 8 48ZM48 18 78 48 48 78 18 48Z"/>
        <circle opacity=".55" cx="48" cy="48" r="37" strokeDasharray="3 6"/>
        <path d="M48 3l2 6-2 6-2-6zM48 81l2 6-2 6-2-6zM3 48l6-2 6 2-6 2zM81 48l6-2 6 2-6 2z" fill={color} opacity=".85"/>
        <path opacity=".5" d={ranged?'M22 65 36 50m24-4 14-15M26 67l8-8m34-22 8-8':'M30 18q-16 7-16 22M66 78q16-7 16-22'}/>
      </g>
    </svg>
    <Mark className="power-mark" strokeWidth={1.65} />
    <Accent className="power-accent" strokeWidth={1.5} />
  </span>;
}
