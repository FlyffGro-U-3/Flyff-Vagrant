import { companionModel } from './companionGear';
import supplies from '../../public/flyff-vagrant/supply-models.json' with { type: 'json' };
import market from '../../public/flyff-vagrant/market-assets.json' with { type: 'json' };
import library from '../../public/flyff-vagrant/equipo.json' with { type: 'json' };
import { setArmament, artisanArmor, AURORA_WING_NAME, collectionVisual, fittedKnuckleModel } from './artisanEquipment';
import { getAdminConfigSync } from '../services/adminConfigService';
import { starterArmorModel } from './classIdentity';
import type { ItemSlot } from '../types/game';

type Sex = 'male' | 'female';
type Item = { name: string; slot: ItemSlot; setName?: string };
type ItemAssets = { icon: string; model?: string; appearance?: string };
const assets = market.items as Record<string, ItemAssets>;
const sets = market.sets as Record<string, Partial<Record<Sex, string>>>;

export function itemAssets(name: string): ItemAssets | undefined {
  if (name === 'Pociones duales HP/MP') return {icon:'ui/hp_potion.png'};
  if (name === 'Balas de cañón') return {icon:'ui/items/cannonball.svg'};
  return assets[name];
}

export function itemModelFile(item: Item): string | undefined {
  const collection = collectionVisual(item);
  if (collection) return collection;
  const direct = itemAssets(item.name)?.model;
  if (direct) return fittedKnuckleModel(direct);
  const supply = Object.hasOwn(supplies,item.name) && supplies[item.name as keyof typeof supplies];
  if (supply) return supply;
  if (item.slot === 'pet') return companionModel(item.name) ?? 'monstruos/aibatt.glb';
  if (item.slot === 'pendant' || item.slot === 'ring1' || item.slot === 'ring2') {
    return item.slot === 'pendant' ? 'equipo/jewelry_pendant.glb' : 'equipo/jewelry_ring.glb';
  }
  const armament = setArmament(item.name) ?? (library.weapons as Record<string, string>)[item.name];
  return (armament && fittedKnuckleModel(armament)) ??
    (library.wings as Record<string, string>)[item.name] ??
    (item.slot === 'wings' ? getAdminConfigSync().items.wingCatalog.find((w: { name: string }) => w.name === item.name)?.glb ??
      (item.name === AURORA_WING_NAME ? 'equipo/wing_flyff-vagrant_feather.glb' : undefined) : undefined);
}

export function collectionIcon(file: string | undefined) {
  if (file && /^equipo\/colecciones\/tienda-[^-]+-\d+-(pendant|ring1|ring2)\.glb$/.test(file)) {
    return file.replace('equipo/','ui/').replace(/\.glb$/,'.webp');
  }
  return file?.startsWith('equipo/colecciones/') ? file.replace('equipo/','ui/').replace(/\.glb$/,'.svg') : undefined;
}

export function armorModelFile(item: Pick<Item, 'slot' | 'setName'>, sex: Sex): string | undefined {
  const name = artisanArmor(item.setName)?.base ?? item.setName;
  if (!name || !['armor', 'pants', 'helm', 'gloves', 'boots'].includes(item.slot)) return;
  const starter = starterArmorModel(name, sex);
  if (starter) return starter;
  const variants = sets[name] ?? (library.sets as Record<string, Record<Sex,string>>)[name];
  return variants?.[sex] ?? variants?.[sex === 'male' ? 'female' : 'male'];
}

export function isFullSuit(item: Item | undefined): boolean {
  return item?.slot === 'armor' && Boolean(itemAssets(item.name) && item.setName && sets[item.setName]);
}

export function previewModelFile(item: Item, sex: Sex): string | undefined {
  return itemModelFile(item) ?? armorModelFile(item, sex) ?? armorModelFile(item, sex === 'male' ? 'female' : 'male');
}

export function itemPortraitFile(item:Item, sex:Sex) {
  const model = itemModelFile(item);
  const armor = armorModelFile(item,sex);
  const stem = (model ?? armor)?.split('/').pop()?.replace(/\.glb$/,'');
  return collectionIcon(model) ?? itemAssets(item.name)?.icon ??
    (['ring1','ring2','pendant'].includes(item.slot) ? `ui/items/${item.slot}.webp` :
      stem ? `ui/items/${stem}${armor && !model ? '-'+item.slot : ''}.webp` : undefined);
}
