import {GAME_CONFIG,resolveGameName,type GameName} from "./constants";
export const PREFERENCE_EVENT="sequence-game-preference";
const RECENT_KEY="sequence:recent-game",FAVORITES_KEY="sequence:favorite-games";
export function recentGame():GameName|null{try{return resolveGameName(localStorage.getItem(RECENT_KEY)??"");}catch{return null;}}
export function rememberGame(game:GameName){try{localStorage.setItem(RECENT_KEY,game);window.dispatchEvent(new Event(PREFERENCE_EVENT));}catch{}}
export function favoriteGames():GameName[]{try{const stored=JSON.parse(localStorage.getItem(FAVORITES_KEY)??"[]");return Array.isArray(stored)?stored.filter((g):g is GameName=>typeof g==="string"&&Object.hasOwn(GAME_CONFIG,g)):[];}catch{return [];}}
export function saveFavoriteGames(games:GameName[]){try{localStorage.setItem(FAVORITES_KEY,JSON.stringify(games));window.dispatchEvent(new Event(PREFERENCE_EVENT));}catch{}}
