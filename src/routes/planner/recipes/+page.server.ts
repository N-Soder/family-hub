import { db } from '$lib/server/db';
import { recipeIndex } from '$lib/server/domain/recipes';

export const load = () => ({ recipes: recipeIndex(db()) });
