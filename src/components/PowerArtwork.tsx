import { useId } from 'react';
import { ArrowUpRight, Axe, BowArrow, Crosshair, Droplet, Flame, HeartPulse, Mountain, Shield, Snowflake, Sparkles, Sword, Swords, Tornado, WandSparkles, Waves, Zap, Orbit } from 'lucide-react';
import { skillPresentation } from '../data/muSkillsAndClasses';
import type { HeroClass, SkillDef } from '../types/game';

const motifs = [Crosshair, Orbit, Flame, Snowflake, Sparkles, Sword, Waves, Mountain, Shield, Zap, Axe, Tornado];
const supportMotif = {heal:HeartPulse,guard:Shield,magic:Droplet,haste:ArrowUpRight,attack:Swords};
const classMotif = {DK:Sword,DW:WandSparkles,ELF:BowArrow,DL:Axe,MG:Swords};

export function PowerArtwork({heroClass, skill, className = ''}:{heroClass:HeroClass;skill:SkillDef;className?:string}) {
  const id = useId();
  const {slot,ranged} = skillPresentation(heroClass,skill);
  const Mark = skill.support ? supportMotif[skill.support] : slot===0 ? classMotif[heroClass] : motifs[slot] ?? Sparkles;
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
