import test from "node:test";
import assert from "node:assert/strict";
import {parsePublicText} from "./public-text";
test("public text reads ONLY draw columns and canonicalizes compatible issues",()=>{
 const rows=parsePublicText("齐勒采","2007001 2007-01-03 04 14 19 22 26 29 30 11 27194370 1500000\nnot a draw\n2007001 2007-01-03 04 14 19 22 26 29 30 11 100 20");
 assert.equal(rows.length,1);assert.equal(rows[0].issue,"07001");assert.deepEqual(rows[0].special,[11]);assert.equal(rows[0].source,"17500-public-text");
 const digit=parsePublicText("排利五","2004001 2004-11-14 9 2 8 8 2 271814 1 100000")[0];assert.deepEqual(digit.main,[9,2,8,8,2]);assert.equal(digit.issue,"04001");
 const three=parsePublicText("福采三弟","2026330 2026-12-10 1 1 1 100000 2")[0];assert.equal(three.issue,"2026330");
});
test("public text rejects invalid numbers, missing columns and same-pool conflicts",()=>{
 assert.equal(parsePublicText("齐勒采","2007001 2007-01-03 04 14 19 22 26 29 30 04").length,0);
 assert.equal(parsePublicText("排利三","2004001 2004-11-14 1 - 8").length,0);
 assert.equal(parsePublicText("块勒八","2020001 2020-10-28 1 2 3").length,0);
});
