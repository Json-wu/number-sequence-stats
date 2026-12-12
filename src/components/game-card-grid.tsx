"use client";
import type {CatalogEntry} from "@/lib/catalog";
import type {GameName} from "@/lib/constants";
import type {BrowseIntent} from "./home-dashboard";
import {GameCard} from "./game-card";
export function GameCardGrid({entries,intent,favorites,onToggleFavorite}:{entries:CatalogEntry[];intent:BrowseIntent;favorites:GameName[];onToggleFavorite:(game:GameName)=>void}){
 return <div className="game-grid">{entries.map(entry=><GameCard key={entry.name} entry={entry} intent={intent} favorite={favorites.includes(entry.name)} onToggleFavorite={()=>onToggleFavorite(entry.name)}/>)}</div>;
}
