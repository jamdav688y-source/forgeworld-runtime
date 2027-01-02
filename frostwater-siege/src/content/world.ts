import type { BuildingId, FactionId, Resource } from '../campaign/types.ts';
export type ConditionId = 'river' | 'highwind' | 'tinder' | 'dusk' | 'resonance' | 'longnight';
export const CONDITIONS: Record<ConditionId, { name: string; desc: string }> = {
  river: { name: 'River’s Breath', desc: 'Ice made from water lasts 1 round longer.' },
  highwind: { name: 'High Wind', desc: 'Height matters more: +1 damage shooting downhill, -1 shooting uphill.' },
  tinder: { name: 'Dry Tinder', desc: 'Fires burn 1 round longer.' },
  dusk: { name: 'Hollow Dusk', desc: 'Anyone standing in forest is Concealed beyond 2 tiles. Fire clears the trees.' },
  resonance: { name: 'Resonance', desc: 'Crystal Resonance returns 1 more focus.' },
  longnight: { name: 'The Long Night', desc: 'Every third round, all shallow water freezes for 2 rounds.' },
};
export interface RegionDef {
  id: string; chapter: number; name: string; title: string; intro: string; condition: ConditionId; nodes: string[]; x: number; y: number;
  palette: { sky: string; fog: string; sun: string; ground: string; accent: string }; after: string[];
}
export const REGIONS: Record<string, RegionDef> = Object.fromEntries(([
  { id: 'r1', chapter: 1, name: 'Shattered Crossing', title: 'The Broken Span', x: 16, y: 66, after: [], condition: 'river', nodes: ['r1_1', 'r1_e1', 'r1_2', 'r1_2b', 'r1_3', 'r1_e2'],
    intro: 'Nine winters ago the Frostwater stopped. Two kingdoms had one bridge between them, and someone burned it. What is left is a road on each bank and a great many people on the wrong side.', palette: { sky: '#8fb2cf', fog: '#a9c3d8', sun: '#ffd9ae', ground: '#cfdcea', accent: '#5d8fd6' } },
  { id: 'r2', chapter: 2, name: 'Frostglass Highlands', title: 'The High Passes', x: 32, y: 34, after: ['r1'], condition: 'highwind', nodes: ['r2_1', 'r2_e1', 'r2_2', 'r2_2b', 'r2_3', 'r2_e2'],
    intro: 'The road north climbs until the air is too thin for arguments. The riders of the heights have never taken a side. They take tolls.', palette: { sky: '#9cc4e6', fog: '#c4dcec', sun: '#fff1d6', ground: '#dbe7f2', accent: '#9fc3c9' } },
  { id: 'r3', chapter: 3, name: 'Ashen Marches', title: 'What the Fire Left', x: 55, y: 70, after: ['r2'], condition: 'tinder', nodes: ['r3_1', 'r3_e1', 'r3_2', 'r3_2b', 'r3_3', 'r3_e2'],
    intro: 'South, the clans burned their own forests to keep their children warm. Now there are no forests, and it is still cold.', palette: { sky: '#a08b86', fog: '#8f7f7c', sun: '#ffc79c', ground: '#948c8b', accent: '#e0764a' } },
  { id: 'r4', chapter: 4, name: 'Hollowwood Expanse', title: 'The Patient Court', x: 58, y: 26, after: ['r2'], condition: 'dusk', nodes: ['r4_1', 'r4_e1', 'r4_2', 'r4_2b', 'r4_3', 'r4_e2'],
    intro: 'The wood does not mind winter. It has been waiting for people to leave since before there were people. The Court speaks for it, and never lies, and is never helpful.', palette: { sky: '#6d8a86', fog: '#728f88', sun: '#d6e8b8', ground: '#a9b9ae', accent: '#6fae74' } },
  { id: 'r5', chapter: 5, name: 'Crystal Reach', title: 'The Remembering Stone', x: 78, y: 48, after: ['r3', 'r4'], condition: 'resonance', nodes: ['r5_1', 'r5_e1', 'r5_2', 'r5_2b', 'r5_3', 'r5_e2'],
    intro: 'The Conclave built its halls where the crystals were loudest. Lately the crystals have all been saying the same thing, in the same voice, and the Conclave has started to agree.', palette: { sky: '#7f79b8', fog: '#8f8bc2', sun: '#e6d2ff', ground: '#b9bfdd', accent: '#b58cf0' } },
  { id: 'r6', chapter: 6, name: 'Crown of Winter', title: 'The Pale Regent', x: 90, y: 20, after: ['r5'], condition: 'longnight', nodes: ['r6_1', 'r6_e1', 'r6_2', 'r6_3', 'r6_e2'],
    intro: 'The river begins here, under a palace, under a woman who has not slept in nine years.', palette: { sky: '#33476b', fog: '#4a6288', sun: '#bcd6ff', ground: '#b3c8e2', accent: '#d7e6f5' } },
] as RegionDef[]).map(r => [r.id, r]));
export const NODE_NEXT: Record<string, string[]> = {
  r1_1: ['r1_e1'], r1_e1: ['r1_2', 'r1_2b'], r1_2: ['r1_3'], r1_2b: ['r1_3'], r1_3: ['r1_e2'], r1_e2: [],
  r2_1: ['r2_e1'], r2_e1: ['r2_2', 'r2_2b'], r2_2: ['r2_3'], r2_2b: ['r2_3'], r2_3: ['r2_e2'], r2_e2: [],
  r3_1: ['r3_e1'], r3_e1: ['r3_2', 'r3_2b'], r3_2: ['r3_3'], r3_2b: ['r3_3'], r3_3: ['r3_e2'], r3_e2: [],
  r4_1: ['r4_e1'], r4_e1: ['r4_2', 'r4_2b'], r4_2: ['r4_3'], r4_2b: ['r4_3'], r4_3: ['r4_e2'], r4_e2: [],
  r5_1: ['r5_e1'], r5_e1: ['r5_2', 'r5_2b'], r5_2: ['r5_3'], r5_2b: ['r5_3'], r5_3: ['r5_e2'], r5_e2: [],
  r6_1: ['r6_e1'], r6_e1: ['r6_2'], r6_2: ['r6_3'], r6_3: ['r6_e2'], r6_e2: [],
};
export type Consequence =
  | { k: 'res'; r: Resource; n: number } | { k: 'rep'; f: FactionId; n: number } | { k: 'flag'; id: string } | { k: 'recruit'; id: string }
  | { k: 'card'; id: string } | { k: 'equip'; id: string } | { k: 'injury'; who: string } | { k: 'xp'; n: number } | { k: 'ending'; id: string };
export interface Choice { id: string; text: string; hint: string; needs?: { res?: Partial<Record<Resource, number>>; rep?: Partial<Record<FactionId, number>>; allies?: number }; does: Consequence[]; outcome: string }
export interface WorldEvent { id: string; title: string; eligibility?: string; description: string; variants?: { flag: string; text: string }[]; choices: Choice[]; then?: Consequence[]; thenText?: string }
const res = (r: Resource, n: number): Consequence => ({ k: 'res', r, n }), rep = (f: FactionId, n: number): Consequence => ({ k: 'rep', f, n }), flag = (id: string): Consequence => ({ k: 'flag', id }), card = (id: string): Consequence => ({ k: 'card', id }), equip = (id: string): Consequence => ({ k: 'equip', id });
export const EVENTS: Record<string, WorldEvent> = Object.fromEntries(([
  { id: 'r1_e1', title: 'Smoke on the Far Bank', description: 'Brackwater is a settlement of forty chimneys, three of them lit. A woman meets you at the ditch. "We can hold the walls or we can eat," she says. "We’ve been arguing which." Behind her stands a man in a marshal’s coat with the badges cut off.',
    choices: [
      { id: 'feed', text: 'Give them supplies', hint: 'Costs 2 supplies. Brackwater will remember.', needs: { res: { supplies: 2 } }, does: [res('supplies', -2), rep('crossing', 1), flag('brackwater_fed')], outcome: 'They ration it out on a kitchen table, out loud, so that everyone hears it is fair. Four of them ask when you march on the bridge, and whether you have spare spears.' },
      { id: 'hire', text: 'Offer protection, for pay', hint: 'Gain 45 gold. Costs goodwill.', does: [res('gold', 45), rep('crossing', -1), flag('brackwater_paid')], outcome: 'They pay in rings and candlesticks. You keep your word and post a watch. Nobody looks at you while you do it.' },
      { id: 'pass', text: 'Keep moving. The bridge matters more', hint: 'Gain 1 influence and 20 experience each. They will not forget it either.', does: [res('influence', 1), { k: 'xp', n: 20 }, flag('brackwater_ignored')], outcome: 'You reach the river a day early. That night the fourth, fifth and sixth chimneys go out. Some of Brackwater’s young men sign on with the man who holds the bridge.' },
    ], then: [{ k: 'recruit', id: 'dain' }], thenText: 'The man in the marshal’s coat falls in beside you. "Dain Merrowick," he says. Maera stops walking. She knows the name. Everyone at the Crossing knows the name.' },
  { id: 'r1_e2', title: 'What the Bridgewarden Knew', description: 'Halvard sits on the last stone of the span with his helmet in his lap. "You want to know why I sold the bridge," he says to Maera. "I didn’t. I was told to keep it closed, and paid to ask nothing. By her. The one upriver."',
    choices: [
      { id: 'spare', text: 'Let him go', hint: 'A debt, perhaps.', does: [flag('halvard_spared'), rep('crossing', -1)], outcome: 'He looks at the open road for a long time, like a man handed something in a language he used to speak. Then he goes.' },
      { id: 'trial', text: 'Let the Crossing judge him', hint: 'Gain 2 influence and the Crossing’s respect.', does: [res('influence', 2), rep('crossing', 2), flag('halvard_tried')], outcome: 'They sentence him to rebuild it. He is there every morning before the masons. Nobody speaks to him, and nobody stops him.' },
      { id: 'press', text: 'Make him tell you everything about her', hint: 'Gain 2 essence and a Crown card.', does: [res('essence', 2), card('black_ice'), flag('halvard_pressed')], outcome: 'It takes all night. He tells you about the palace, the drowned hall, the anchors. He tells you she cried when she hired him.' },
    ], then: [{ k: 'recruit', id: 'oriel' }], thenText: 'A scholar with burned sleeves is waiting at the far end of the bridge. "Oriel Vash. I was thrown out of Crystal Reach for asking a question. I believe you’ve just found half the answer."' },
  { id: 'r2_e1', title: 'The Toll of the Heights', description: 'A duelist in ash-clan colours is losing at dice to three riders, apparently on purpose. "They’ll let you through," says Kesh Varrow without looking up, "if somebody bleeds, or somebody pays. They’re traditional."',
    choices: [
      { id: 'duel', text: 'Fight the riders’ champion', hint: 'Maera takes an injury. 40 experience each. Kesh joins.', does: [{ k: 'injury', who: 'maera' }, { k: 'xp', n: 40 }, { k: 'recruit', id: 'kesh' }, flag('duel_won')], outcome: 'Maera wins it ugly. Kesh applauds, then gets up, leaving the dice. "I only work for people who’d do that themselves."' },
      { id: 'pay', text: 'Pay the toll and hire the duelist', hint: 'Costs 40 gold. Kesh joins.', needs: { res: { gold: 40 } }, does: [res('gold', -40), { k: 'recruit', id: 'kesh' }], outcome: 'Kesh counts it twice and gives a quarter back. "For the children at Brackwater. Don’t make a speech."' },
      { id: 'climb', text: 'Climb the face at night', hint: 'Gain Featherstep Boots. Kesh stays behind, for now.', does: [equip('eq_featherstep'), flag('night_climb')], outcome: 'You pass above them in the dark, close enough to hear the dice. On a ledge you find a dead climber with excellent boots.' },
    ] },
  { id: 'r2_e2', title: 'Ysolt’s Horn', description: 'The Galerider’s horn lies in the snow where she fell. Her riders sit their horses in a long line along the ridge. They are not attacking. They are waiting to see what you do with it.',
    choices: [
      { id: 'keep', text: 'Carry it as your own', hint: 'Gain the Herald’s Horn.', does: [equip('eq_horn'), flag('horn_kept')], outcome: 'The line of riders dissolves into the blowing snow. The horn, when you try it, is louder than it should be.' },
      { id: 'return', text: 'Give it back to the riders', hint: 'The riders will answer once.', does: [flag('riders_oath'), card('tailwind'), card('eagle_eye')], outcome: 'The youngest takes it. She is perhaps fifteen. "Once," she says. "When you need the wind. Once."' },
      { id: 'sell', text: 'Sell it in the valley', hint: 'Gain 60 gold and 1 supply.', does: [res('gold', 60), res('supplies', 1), flag('horn_sold')], outcome: 'A merchant pays without haggling, which means it was worth three times as much.' },
    ] },
  { id: 'r3_e1', title: 'Grain and Ash', description: 'The clans’ storehouse has a guard of old men and a queue of children. "Gorrath burned the east forest for a week of heat," the steward tells you. "We cheered." He does not ask you for anything.',
    choices: [
      { id: 'share', text: 'Share your grain', hint: 'Costs 3 supplies. Gorrath will fight with fewer at his side.', needs: { res: { supplies: 3 } }, does: [res('supplies', -3), rep('ashen', 2), flag('grain_shared')], outcome: 'By evening two of Gorrath’s berserkers are in the queue, holding their daughters’ hands, not meeting your eye.' },
      { id: 'trade', text: 'Trade it at a fair price', hint: 'Costs 1 supply. Gain 45 gold.', needs: { res: { supplies: 1 } }, does: [res('supplies', -1), res('gold', 45), rep('ashen', 1)], outcome: 'It is a fair price. The steward thanks you, and writes it down, and shows you the writing.' },
      { id: 'burn', text: 'Fire the storehouse', hint: 'Gain 3 essence and Scorched Earth. The clans will hate you.', does: [res('essence', 3), rep('ashen', -3), card('scorched_earth'), flag('store_burned')], outcome: 'Oriel gathers what the fire leaves, and does not speak to you for two days. Gorrath’s army does not need telling why it fights.' },
    ] },
  { id: 'r3_e2', title: 'Gorrath’s Children', description: 'The warlord is dead and still too hot to bury. His three children stand by the cairn. The eldest has his axe and can barely lift it. "So," she says, "are we yours, or nobody’s?"', variants: [{ flag: 'store_burned', text: 'The warlord is dead and still too hot to bury. His three children stand by the cairn. The eldest has his axe. "You burned the store," she says. "My brother counted the sacks."' }],
    choices: [
      { id: 'oath', text: '"Neither. Stand with us."', hint: 'Needs the clans’ goodwill (Ashen 1). They will march to the Crown.', needs: { rep: { ashen: 1 } }, does: [rep('ashen', 1), flag('ash_oath')], outcome: 'She plants the axe and it stays up by itself. "With," she repeats, testing it, as if the word had a good weight.' },
      { id: 'forge', text: 'Ask for the forge-secret', hint: 'Gain the Emberforged Maul.', does: [equip('eq_ember_hammer'), rep('ashen', -1), flag('forge_taken')], outcome: 'She tells you, because you could make her. The hammer is the best thing you have ever held. It never quite cools.' },
      { id: 'leave', text: 'Leave them their land', hint: 'Gain 2 influence and 30 gold.', does: [res('influence', 2), res('gold', 30), flag('ash_free')], outcome: '"Nobody’s, then," she says, and seems to grow an inch.' },
    ], then: [{ k: 'recruit', id: 'kesh' }], thenText: 'Kesh Varrow is at the cairn too, hat in hand. Whatever was owed to Gorrath, it is paid now.' },
  { id: 'r4_e1', title: 'The Court Sets a Price', description: 'The Hollow Court receives you in a clearing that was not there this morning. "You may pass," it says, with several mouths, "for something you will miss."',
    choices: [
      { id: 'memory', text: 'Maera offers the night of the bridge', hint: 'The Court is moved. Something is lost.', does: [rep('hollow', 2), flag('memory_given'), { k: 'xp', n: 30 }], outcome: 'Afterwards Maera sleeps through the night for the first time in nine years. In the morning she asks Sevrin, politely, what the forty tally marks inside her shield are for.' },
      { id: 'essence', text: 'Offer essence', hint: 'Costs 2 essence.', needs: { res: { essence: 2 } }, does: [res('essence', -2), rep('hollow', 1), card('grasping_roots')], outcome: '"This is only expensive," says the Court, a little disappointed, and lets you by.' },
      { id: 'refuse', text: 'Refuse, and walk on', hint: 'Gain 1 influence. The wood will be less polite.', does: [res('influence', 1), rep('hollow', -1), flag('court_refused')], outcome: 'The clearing closes behind you like a mouth deciding something.' },
    ] },
  { id: 'r4_e2', title: 'The Empty Throne', description: 'Without Ruun the wood is listening for instructions. His throne is a stump with one green shoot. Everyone looks at you. So, in its way, does the shoot.',
    choices: [
      { id: 'empty', text: 'Leave it empty', hint: 'The Court understands this better than it lets on.', does: [rep('hollow', 1), flag('hollow_oath')], outcome: 'There is a long rustle that Tamsin insists was laughter. "It has been waiting nine hundred years," says the Court, "for someone to not sit down."' },
      { id: 'steward', text: 'Name a steward from Brackwater', hint: 'Gain 2 influence. The Crossing gains timber.', does: [res('influence', 2), res('supplies', 2), rep('crossing', 1), rep('hollow', -1), flag('steward_named')], outcome: 'The steward is competent and brings an axe. The shoot turns, slowly, to face away from him.' },
      { id: 'seed', text: 'Take the shoot with you', hint: 'Gain Wolf Spirit and Overgrowth.', does: [card('wolf_spirit'), card('overgrowth'), flag('seed_taken')], outcome: 'You carry it in a boot. At night, things with lamplit eyes lie down around the camp, facing outward.' },
    ] },
  { id: 'r5_e1', title: 'Oriel’s Question', description: 'Under the choir hall Oriel finally asks it aloud, hand flat on the largest crystal: "What are you remembering?" The answer comes in a girl’s voice, frightened and very practical. *If I let go the river takes both cities. So I will not let go. So I will not let go.*',
    choices: [
      { id: 'listen', text: 'Listen to all of it', hint: 'Learn the truth of the Crown. The Conclave’s doubters take heart.', does: [rep('crystal', 1), flag('truth_known'), res('essence', 1)], outcome: 'Nine winters ago there was a flood coming. There was one crown that could stop a river, and one person awake. Everything since has been a girl holding a door shut.' },
      { id: 'silence', text: 'Silence the stone', hint: 'Gain 3 essence. The hymn stops.', does: [res('essence', 3), rep('crystal', -1), flag('stone_silenced')], outcome: 'The quiet is enormous. Upstairs, for the first time in years, the choir has to decide what to sing.' },
      { id: 'hymn', text: 'Let Oriel copy the hymn', hint: 'Gain the Crystal Locket and 25 experience each.', does: [equip('eq_locket'), { k: 'xp', n: 25 }, flag('hymn_copied')], outcome: 'Oriel writes until the candle dies, and then keeps writing.' },
    ] },
  { id: 'r5_e2', title: 'The Conclave Votes', description: 'Without its Cantor the Conclave remembers that it used to hold votes. Sixty scholars, one question on the slate: what is the stone for? They would like you to speak.',
    choices: [
      { id: 'open', text: '"Open the doors. Teach anyone."', hint: 'Costs 1 influence. Adepts will march to the Crown.', needs: { res: { influence: 1 } }, does: [res('influence', -1), rep('crystal', 2), flag('conclave_oath')], outcome: 'It passes by four. By nightfall there is a ferryman in the front row, asking why the good ones are all at the back.' },
      { id: 'seal', text: '"Seal it, until someone understands it."', hint: 'Gain 3 essence and Mirror Ward.', does: [res('essence', 3), card('mirror_ward'), rep('crystal', -1), flag('conclave_sealed')], outcome: 'It passes by twenty. Frightened people like a door.' },
      { id: 'shard', text: 'Ask for the Crown Shard in the vault', hint: 'Gain the Crown Shard.', does: [equip('eq_crownshard'), flag('shard_taken')], outcome: 'They hand it over quickly, with tongs. Whoever carries it dreams of water.' },
    ] },
  { id: 'r6_e1', title: 'The Letter', description: 'A servant of ice brings a letter, folded small. *I know you have come to stop this. I would like that. I do not know how to do it without everybody drowning, and I have been thinking about it for nine years. If you have a plan, please say so before we start. — Y.*', variants: [{ flag: 'truth_known', text: 'A servant of ice brings a letter, folded small, in the handwriting of the voice beneath the choir hall. *You heard me, in the stone. So you know. If you have a plan, please say so before we start. — Y.*' }],
    choices: [
      { id: 'answer', text: 'Answer honestly', hint: 'Costs 2 influence. She will begin the battle Weakened by doubt.', needs: { res: { influence: 2 } }, does: [res('influence', -2), flag('letter_answered')], outcome: 'You write four drafts. The one you send says: *Not yet. But you would not be the only one holding it.*' },
      { id: 'read', text: 'Read it aloud to the squad', hint: 'Your squad enters the last battle with a 5-point Barrier.', does: [flag('letter_read')], outcome: 'Nobody says anything. Then Dain Merrowick, who burned a bridge once to save a city, asks to keep the letter.' },
      { id: 'burn', text: 'Burn it', hint: 'Gain 3 essence and 30 experience each.', does: [res('essence', 3), { k: 'xp', n: 30 }, flag('letter_burned')], outcome: 'It burns blue, and takes a long time about it.' },
    ] },
  { id: 'r6_e2', title: 'The Crown', description: 'It comes off in Maera’s hands. It weighs nothing at all. Under the floor the river, which has been waiting nine years, takes a breath. Ysmaire sits down on the step like a girl let out of school. "You have a little while," she says. "I’m sorry. What did you decide?"',
    choices: [
      { id: 'break', text: 'Break it', hint: 'Winter ends, all at once.', does: [{ k: 'ending', id: 'break' }], outcome: '' },
      { id: 'wear', text: 'Wear it', hint: 'The river stays. So do you.', does: [{ k: 'ending', id: 'wear' }], outcome: '' },
      { id: 'share', text: 'Share it', hint: 'Needs three peoples sworn to you, each carrying a piece.', needs: { allies: 3 }, does: [{ k: 'ending', id: 'share' }], outcome: '' },
    ] },
] as WorldEvent[]).map(e => [e.id, e]));
/** Oaths that count as a sworn people for the final choice. */
export const OATHS: Record<FactionId, { flag: string[]; name: string; unit: string }> = {
  crossing: { flag: ['brackwater_fed', 'halvard_tried'], name: 'The Crossing', unit: 'militia' }, ashen: { flag: ['ash_oath'], name: 'The Ash Clans', unit: 'ash_guard' },
  hollow: { flag: ['hollow_oath'], name: 'The Hollow Court', unit: 'hollow_archer' }, crystal: { flag: ['conclave_oath'], name: 'The Conclave', unit: 'conclave_adept' },
};
export const ENDINGS: Record<string, { title: string; text: string }> = {
  break: { title: 'The Thaw', text: 'The river goes all at once, and it goes loudly. You have four hours’ warning, and you spend them running. Both lower cities are lost; almost nobody in them is. In the spring there are flowers on ground that has not seen the sun in nine years, and a new river nobody has named. Ysmaire plants something in the mud and waits, with great interest, to see what it is.' },
  wear: { title: 'The Warden of the River', text: 'It is very quiet, wearing it. You can feel every fish. The winter grows gentler, because you are not alone the way she was, and because you ask for help. On clear nights someone rows out to the palace with bread and the news. Nobody drowns. You have been meaning to take it off for some time now.' },
  share: { title: 'The Many-Handed Crown', text: 'It breaks cleanly into as many pieces as there are hands. Each is a small, bearable cold. The river is let down slowly, a lock at a time, by people who used to be at war and now have to agree on Tuesdays. It takes three years. It is tedious and it is a marvel. On the last day Maera walks out onto the new bridge, and the water under it is moving.' },
};
export const EPILOGUE: { flag: string; text: string }[] = [
  { flag: 'brackwater_fed', text: 'Brackwater lights all forty chimneys at midwinter, and leaves an empty chair at each table.' }, { flag: 'brackwater_ignored', text: 'Brackwater is a ditch and some stones. Maera goes there once a year.' }, { flag: 'brackwater_paid', text: 'Brackwater survives, and tells its children to get the price in writing.' },
  { flag: 'halvard_spared', text: 'A man without a name keeps a ferry on the upper river and never charges.' }, { flag: 'halvard_tried', text: 'Halvard lays the last stone of the new bridge, and then sits beside it until dark.' }, { flag: 'memory_given', text: 'Maera still has the shield with forty marks in it. Sevrin has told her what they are for. She asked to be told again every year.' },
  { flag: 'store_burned', text: 'In the Ashen Marches your name is used to frighten children, and it works.' }, { flag: 'ash_oath', text: 'Gorrath’s daughter can lift the axe now. Mostly she uses it on firewood.' }, { flag: 'hollow_oath', text: 'Nobody sits on the throne in the Hollowwood. It has become a rather fine tree.' },
  { flag: 'conclave_oath', text: 'The Conclave’s front row is full of ferrymen. The good questions come from there.' }, { flag: 'riders_oath', text: 'The riders came, once, when the wind was needed. They said so afterwards at every opportunity.' }, { flag: 'letter_answered', text: 'Ysmaire kept your answer. She has it framed.' },
];
export interface Line { who: string; text: string }
export const DIALOGUE: Record<string, { before?: Line[]; after?: Line[] }> = {
  r1_1: { before: [{ who: 'Tamsin', text: 'Three of them, and they’ve picked the worst possible place to stand. Let me have the rock.' }, { who: 'Maera', text: 'Then we take the road, and you take the rock. Stay where I can reach you.' }], after: [{ who: 'Sevrin', text: 'They weren’t raiders last winter. That one used to mend nets.' }] },
  r1_2: { before: [{ who: 'Sevrin', text: 'Listen. It’s shallow there. I can make that a road, for a little while.' }] }, r1_2b: { before: [{ who: 'Dain', text: 'Fewer men below the landing. Better ones. I’d have put them there too.' }] },
  r1_3: { before: [{ who: 'Halvard', text: 'Sergeant.' }, { who: 'Maera', text: 'Captain. Get off my bridge.' }, { who: 'Dain', text: 'His shield is the problem. Nobody’s shield is behind them.' }], after: [{ who: 'Maera', text: 'Forty stood here. I want you to know I can name them.' }] },
  r2_1: { before: [{ who: 'Oriel', text: 'Every step is higher than the last, and every step has an archer on it. I’d like it noted that I’m a scholar.' }] }, r2_2: { before: [{ who: 'Dain', text: 'We don’t need to win. We need to still be here at dusk.' }] }, r2_2b: { before: [{ who: 'Tamsin', text: 'Quiet. Quick. And do not stand still on the ice.' }] },
  r2_3: { before: [{ who: 'Ysolt', text: 'You walked up? On feet?' }, { who: 'Sevrin', text: 'She’s fast. So we make the ground slow.' }], after: [{ who: 'Ysolt', text: 'Ah. So that’s what the ground feels like.' }] },
  r3_1: { before: [{ who: 'Oriel', text: 'Everything here is either burnt or about to be. Mind the trees.' }] }, r3_2: { before: [{ who: 'Maera', text: 'Both wagons. I don’t care which side eats it, as long as it isn’t the fire.' }] }, r3_2b: { before: [{ who: 'Sevrin', text: 'Smell that? If they throw fire in here we all go up. So do they.' }] },
  r3_3: { before: [{ who: 'Gorrath', text: 'Look at you, shivering. I have not been cold in nine years.' }, { who: 'Oriel', text: 'He’s burning himself. Cool him down, or finish it before he peaks.' }], after: [{ who: 'Gorrath', text: 'Is it... snowing? I’d forgotten it did that.' }] },
  r4_1: { before: [{ who: 'Tamsin', text: 'They’re here. Keep a friend beside you; they take the ones who wander.' }] }, r4_2: { before: [{ who: 'Dain', text: 'Two prisoners in the ruins, in plain view. It’s a trap with manners.' }] }, r4_2b: { before: [{ who: 'Court', text: 'The path is forbidden. We mention it in case that helps you choose.' }] },
  r4_3: { before: [{ who: 'Ruun', text: 'You are very quick. All of you. Like sparks.' }, { who: 'Dain', text: 'Break them up. One shove is worth three swings here.' }], after: [{ who: 'Ruun', text: 'Oh. Spring. I had it on the tip of my...' }] },
  r5_1: { before: [{ who: 'Oriel', text: 'I know this place. Get me onto the crystal and keep me there.' }] }, r5_2: { before: [{ who: 'Oriel', text: 'Three anchors. They’re holding the storm up. Or holding something down.' }] }, r5_2b: { before: [{ who: 'Oriel', text: 'This is the door I was expelled for.' }] },
  r5_3: { before: [{ who: 'Ilyth', text: 'You’re flat, Oriel. You were always flat.' }, { who: 'Oriel', text: 'She’s nothing off the crystal. Please, somebody push her.' }], after: [{ who: 'Ilyth', text: 'It’s stopped. Oh, it’s stopped. What was it saying?' }] },
  r6_1: { before: [{ who: 'Maera', text: 'The gate’s open.' }, { who: 'Dain', text: 'It isn’t a trap. I think she’s just... stopped closing it.' }] }, r6_2: { before: [{ who: 'Sevrin', text: 'The river’s under the floor. It’s awake. It knows we’re here.' }] },
  r6_3: { before: [{ who: 'Ysmaire', text: 'You crossed the river. I had hoped you would not have to.' }, { who: 'Maera', text: 'Take it off.' }, { who: 'Ysmaire', text: 'I can’t. That’s rather the whole difficulty.' }], after: [{ who: 'Ysmaire', text: 'Quickly, please. Before I decide to be brave again.' }] },
};
export interface BuildingDef { id: BuildingId; name: string; icon: string; flavour: string; levels: { desc: string; cost: Partial<Record<Resource, number>> }[] }
const B = (id: BuildingId, name: string, icon: string, flavour: string, ...levels: [string, Partial<Record<Resource, number>>][]): BuildingDef => ({ id, name, icon, flavour, levels: levels.map(([desc, cost]) => ({ desc, cost })) });
export const BUILDINGS: Record<BuildingId, BuildingDef> = Object.fromEntries([
  B('council', 'War Council', '⚑', 'A door on trestles, and a map with too many pins.', ['Start battles with 1 extra Command.', { gold: 40, influence: 1 }], ['Deploy a fifth hero.', { gold: 70, influence: 3 }], ['Start battles with 2 extra Command in total.', { gold: 90, influence: 4 }]),
  B('training', 'Training Hall', '⚔', 'Straw men, lovingly repaired.', ['Retrain a hero’s skills for 1 essence.', { gold: 30 }], ['Heroes left in reserve earn full experience.', { gold: 55, influence: 1 }], ['All heroes earn 25% more experience.', { gold: 80, influence: 2 }]),
  B('archive', 'Arcane Archive', '✦', 'Books that are warm to the touch.', ['Upgrade cards for 1 essence each.', { gold: 35 }], ['Research: once per battle won, choose one of three new cards for 1 essence.', { gold: 55, essence: 1 }], ['Battle rewards offer a fourth choice.', { gold: 80, essence: 3 }]),
  B('forge', 'Forge', '⚒', 'The only warm room.', ['Craft tier 1 equipment.', { gold: 30 }], ['Craft tier 2 equipment.', { gold: 50, essence: 1 }], ['Craft tier 3 equipment.', { gold: 70, essence: 2 }]),
  B('infirmary', 'Infirmary', '✚', 'Clean sheets, somehow.', ['Treat an injury for 1 supply.', { gold: 25 }], ['One injury heals freely after each battle.', { gold: 50, supplies: 1 }], ['Heroes begin battles with a 3-point Barrier.', { gold: 80, essence: 2 }]),
  B('scout', 'Scout Lodge', '◎', 'Tamsin’s friends. Do not ask for surnames.', ['Reveal enemy forces and commanders’ habits before battle.', { gold: 25 }], ['Reveal reinforcements: when, where and what.', { gold: 45, influence: 1 }], ['Enemy commanders begin battle Marked and Revealed.', { gold: 75, influence: 2 }]),
  B('depot', 'Supply Depot', '▤', 'Everything is labelled. Some labels are true.', ['Buy and carry up to 2 consumables.', { gold: 25 }], ['Carry up to 4.', { gold: 45, supplies: 1 }], ['Gain 1 supply after every victory. Carry up to 6.', { gold: 70, influence: 1 }]),
].map(b => [b.id, b])) as Record<BuildingId, BuildingDef>;
