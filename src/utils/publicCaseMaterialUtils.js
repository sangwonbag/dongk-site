import { caseMaterialIndex } from '../data/caseMaterialIndex.generated.js';
import { createCaseMaterialResolver } from './caseMaterialResolver.js';

// Public case links and titles need no product images, descriptions or prices.
const materials = caseMaterialIndex.map(([id, code, brand, category]) => ({ id, code, brand, category }));
export const { matchMaterialFromText, resolveCaseMaterialLinks } = createCaseMaterialResolver(materials);
