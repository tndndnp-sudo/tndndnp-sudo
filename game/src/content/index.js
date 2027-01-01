// Активный пакет контента: свой из админки, либо заводской шаблон.
import { defaultPack } from './templates.js';
import { sanitizePack } from './validate.js';
import { CUSTOM_PACK } from './pack.js';

const base = defaultPack();

export const IS_CUSTOM_CONTENT = !!CUSTOM_PACK;
export const CONTENT = CUSTOM_PACK ? sanitizePack(CUSTOM_PACK, base) : base;

export { defaultPack };
