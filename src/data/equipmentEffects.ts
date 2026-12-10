import { artisanArmor, artisanWeapon } from './artisanEquipment';

const elements: Record<string, readonly [number, number, number]> = {
  Luz: [0xffe69a, 1.4, 0.21], Viento: [0xb9f0ae, 2.1, 0.38],
  Tierra: [0xc6ab74, 0.95, 0.09], Sombra: [0x9f7bdb, 1.1, 0.12],
  Agua: [0x63c5ff, 1.65, 0.23], Fuego: [0xff9351, 3, 0.48],
  Escarcha: [0xa1edff, 1.3, 0.18], Vacío: [0x8078f0, 0.85, 0.25],
  Tormenta: [0xc0d2ff, 3.7, 0.3], Nácar: [0xffdfa8, 1.05, 0.16],
  Aurora: [0x7cebd9, 1.8, 0.28], Crepúsculo: [0xffab82, 1.2, 0.19],
};

export const GEAR_GLOW_LEVELS = [6,7,8,9,10,11,12,13] as const;

export function gearGlowStrength(level: number): number {
  if (!Number.isFinite(level) || level < 6) return 0;
  return [0.20,0.30,0.40,0.50,0.60,0.70,0.80,1][Math.min(13,Math.floor(level))-6];
}

const patterns = ['ray','crystal','mote'] as const;

function mixPalette(a: number,b: number) {
  return [16,8,0].reduce((rgb,shift)=>
    rgb | (Math.round(((a>>shift)&255)*.62 + ((b>>shift)&255)*.38)<<shift),0);
}

export function equipmentEffect(item: { name: string; setName?: string; element?: string; slot?: string }) {
  const weapon = artisanWeapon(item.name);
  const finish = artisanArmor(item.setName)?.color ?? weapon?.trim;
  const element = item.element && Object.hasOwn(elements, item.element) ? elements[item.element] : undefined;
  const family = item.setName || item.name;
  let signature = 2166136261;
  for (const ch of family) signature = Math.imul(signature ^ ch.charCodeAt(0), 16777619) >>> 0;
  const accent = element?.[0] ?? finish ?? 0xc8e3f2;
  const color = finish === undefined ? accent : mixPalette(finish, accent);
  const pattern = patterns[signature % patterns.length];
  const baseRate = element?.[1] ?? 1.2;
  const phase = ((signature % 173) / 173 + (item.slot?.charCodeAt(0) ?? 0) / 17) * Math.PI * 2;
  return { finish, color, rate: Math.min(2.2,baseRate*.54 + (signature%31)*.018),
    drift: element?.[2] ?? .22, phase, pattern, texture: `ui/glints/${pattern}.svg` };
}
