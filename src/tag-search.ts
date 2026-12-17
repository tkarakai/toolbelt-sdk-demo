// A catalog the plugin searches (`TagCatalog.search`, capability `ui.tag-search`, ToolBelt 0.43.0):
// Forms › Links' pickers ask SDK Explorer for the fixtures a query is about, beyond its words. It
// ranks them by a fixed list of topics per fixture, so typing "tidy up" (no fixture's words) finds
// the cleaning ones under "Related fixtures", and "offline" shows the group's note alone. Reads only.
import type {TagSearchResult} from '@toolbelt/sdk';
import {LINK_FIXTURES} from './scenarios';

/** What each Links fixture is about, in other words than its title (f1 Draft the outline … f12 Plan the next one). */
const TOPICS:Record<string,string[]>={
 f1:['write','writing','plan','start','begin'],f2:['check','read','quality','feedback'],f3:['release','deliver','launch','publish'],
 f4:['write','writing','document','memo'],f5:['check','verify','urls','broken'],f6:['tidy','clean','cleanup','order','up'],
 f7:['name','tidy','order','clean'],f8:['order','tidy','queue','up'],f9:['color','colour','theme','paint'],
 f10:['clean','cleanup','tidy','free','space'],f11:['keep','store','clean','old'],f12:['plan','future','next','later'],
};
/** The group's heading in the picker. */
export const LINK_SEARCH_LABEL='Related fixtures';
/** The note a query with this word shows, alone: how a plugin says why it found nothing more. */
export const LINK_SEARCH_OFF='offline';

/**
 * The Links fixtures a query is about by topic (`onTagSearch` for the `links` catalog), the most
 * topics shared first; the picker shows those the words didn't already match. Null: no fixture
 * shares a topic.
 */
export function linkSearch(query:string):TagSearchResult{
 const words=query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
 if(words.includes(LINK_SEARCH_OFF))return{values:[],label:LINK_SEARCH_LABEL,note:'The fixture search is off for “offline”: this note says why, as a real plugin would'};
 const scored=LINK_FIXTURES.map((v,i)=>({v,i,n:words.filter(w=>TOPICS[v]!.includes(w)).length})).filter(s=>s.n>0).sort((a,b)=>b.n-a.n||a.i-b.i);
 return scored.length?{values:scored.map(s=>s.v),label:LINK_SEARCH_LABEL}:null;
}
