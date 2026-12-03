import type { HeroClass } from '../types/game';

export const classIdentity = {
  DK: { title: 'Slayer', armor: 'Mer01', weapon: 'Wooden Sword', armament: 'Espada', specialty: 'Espadas · cuerpo a cuerpo' },
  DW: { title: 'Mentalist', armor: 'Psy01', weapon: 'Seal Wand', armament: 'Varita', specialty: 'Varitas · magia psíquica' },
  ELF: { title: 'Crackshooter', armor: 'Acr01', weapon: 'Woodness Bow', armament: 'Arco', specialty: 'Arcos · tiro a distancia' },
  DL: { title: 'Force Master', armor: 'Ass01', weapon: 'Overam Knuckle', armament: 'Guantelete', specialty: 'Guanteletes · cuerpo a cuerpo' },
  MG: { title: 'Arcanist', armor: 'Ele01', weapon: 'Astrol Staff', armament: 'Báculo elemental', specialty: 'Báculos · magia elemental' },
} as const satisfies Record<HeroClass, {
  title: string; armor: string; weapon: string; armament: string; specialty: string;
}>;

const starterArmors = new Map<string,string>(
  Object.values(classIdentity).map(spec => [`Aprendiz ${spec.title}`,spec.armor]),
);

export function classDisplayName(classType: HeroClass) {
  return classIdentity[classType]?.title ?? 'Aventurero';
}

export function starterArmorModel(setName: string | undefined, sex: 'male' | 'female') {
  const family = setName && starterArmors.get(setName);
  return family ? `equipo/${family}_${sex}.glb` : undefined;
}

// Some imported shop rows use class codes inherited from a different game.
// Group current stock by the actual model; existing equipment stays usable.
export function armamentClasses(file: string | undefined): readonly HeroClass[] | undefined {
  if (!file) return;
  if (isFittedGauntlet(file)) return ['DL'];
  const kind = /\/item_wea([a-z]{3})/i.exec(file)?.[1]?.toLowerCase();
  switch (kind) {
    case 'swo': case 'swt': case 'axe': case 'axt': return ['DK'];
    case 'wan': return ['DW'];
    case 'bow': return ['ELF'];
    case 'knu': return ['DL'];
    case 'sta': return ['MG'];
    case 'che': return ['DL'];
    case 'yoy': return [];
  }
}

export function isFittedGauntlet(file: string) {
  return /^equipo\/colecciones\/(?:tienda|invasion)-dl-\d+-weapon\.glb$/.test(file);
}
