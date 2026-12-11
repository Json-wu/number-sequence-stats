import {cacheKeys,getRedis} from "./redis";
import type {GameName} from "./constants";
export async function invalidateGameCache(game:GameName):Promise<void>{
 const redis=getRedis(),keys=new Set([cacheKeys.stats(game),cacheKeys.latest(game)]);let cursor="0";
 do{const [next,found]=await redis.scan(cursor,"MATCH",`${cacheKeys.stats(game)}*`,"COUNT",100);cursor=next;found.forEach(key=>keys.add(key));}while(cursor!=="0");
 await redis.del(...keys);
}
