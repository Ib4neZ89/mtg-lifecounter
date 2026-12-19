import type { ManaColor } from './tokens';

/**
 * Built-in planeswalkers: English and German card names (German from German printings),
 * colours and printed starting loyalty. Data: Scryfall card search (December 2026).
 * Set 'war' = War of the Spark (all planeswalkers of the set).
 */
export interface PlaneswalkerInfo {
  id: string;
  en: string;
  de: string;
  colors: ManaColor[];
  loyalty: number;
  set?: 'war';
}

export const PLANESWALKERS: readonly PlaneswalkerInfo[] = [
  { id: 'karnTheGreatCreator', en: "Karn, the Great Creator", de: "Karn, der Große Schöpfer", colors: [], loyalty: 5, set: 'war' },
  { id: 'uginTheIneffable', en: "Ugin, the Ineffable", de: "Ugin der Unergründliche", colors: [], loyalty: 4, set: 'war' },
  { id: 'gideonBlackblade', en: "Gideon Blackblade", de: "Gideon Schwarzklinge", colors: ['W'], loyalty: 4, set: 'war' },
  { id: 'teyoTheShieldmage', en: "Teyo, the Shieldmage", de: "Teyo der Schildmagier", colors: ['W'], loyalty: 5, set: 'war' },
  { id: 'theWanderer', en: "The Wanderer", de: "Die Wanderin", colors: ['W'], loyalty: 5, set: 'war' },
  { id: 'jaceWielderOfMysteries', en: "Jace, Wielder of Mysteries", de: "Jace, Beherrscher der Mysterien", colors: ['U'], loyalty: 4, set: 'war' },
  { id: 'kasminaEnigmaticMentor', en: "Kasmina, Enigmatic Mentor", de: "Kasmina, rätselhafte Mentorin", colors: ['U'], loyalty: 5, set: 'war' },
  { id: 'narsetParterOfVeils', en: "Narset, Parter of Veils", de: "Narset, Lüfterin der Schleier", colors: ['U'], loyalty: 5, set: 'war' },
  { id: 'davrielRogueShadowmage', en: "Davriel, Rogue Shadowmage", de: "Davriel, raubender Schattenmagier", colors: ['B'], loyalty: 3, set: 'war' },
  { id: 'lilianaDreadhordeGeneral', en: "Liliana, Dreadhorde General", de: "Liliana, Schreckenshorde-Generalin", colors: ['B'], loyalty: 6, set: 'war' },
  { id: 'obNixilisTheHatetwisted', en: "Ob Nixilis, the Hate-Twisted", de: "Ob Nixilis der Hasserfüllte", colors: ['B'], loyalty: 5, set: 'war' },
  { id: 'chandraFireArtisan', en: "Chandra, Fire Artisan", de: "Chandra, Feuerformerin", colors: ['R'], loyalty: 4, set: 'war' },
  { id: 'jayaVeneratedFiremage', en: "Jaya, Venerated Firemage", de: "Jaya, verehrte Feuermagierin", colors: ['R'], loyalty: 5, set: 'war' },
  { id: 'sarkhanTheMasterless', en: "Sarkhan the Masterless", de: "Sarkhan der Befreite", colors: ['R'], loyalty: 5, set: 'war' },
  { id: 'tibaltRakishInstigator', en: "Tibalt, Rakish Instigator", de: "Thibalt, salopper Aufhetzer", colors: ['R'], loyalty: 5, set: 'war' },
  { id: 'arlinnVoiceOfThePack', en: "Arlinn, Voice of the Pack", de: "Arlinn, Stimme des Rudels", colors: ['G'], loyalty: 7, set: 'war' },
  { id: 'jiangYangguWildcrafter', en: "Jiang Yanggu, Wildcrafter", de: "Jiang Yanggu, Wildnisformer", colors: ['G'], loyalty: 3, set: 'war' },
  { id: 'nissaWhoShakesTheWorld', en: "Nissa, Who Shakes the World", de: "Nissa, Erschütterin der Welt", colors: ['G'], loyalty: 5, set: 'war' },
  { id: 'vivienChampionOfTheWilds', en: "Vivien, Champion of the Wilds", de: "Vivien, Beschützerin der Wildnis", colors: ['G'], loyalty: 4, set: 'war' },
  { id: 'ajaniTheGreathearted', en: "Ajani, the Greathearted", de: "Ajani der Großherzige", colors: ['W', 'G'], loyalty: 5, set: 'war' },
  { id: 'domriAnarchOfBolas', en: "Domri, Anarch of Bolas", de: "Domri, Anarchist des Bolas", colors: ['R', 'G'], loyalty: 3, set: 'war' },
  { id: 'nicolBolasDragongod', en: "Nicol Bolas, Dragon-God", de: "Nicol Bolas, Drachengott", colors: ['U', 'B', 'R'], loyalty: 4, set: 'war' },
  { id: 'ralStormConduit', en: "Ral, Storm Conduit", de: "Ral, Meister der Stürme", colors: ['U', 'R'], loyalty: 4, set: 'war' },
  { id: 'sorinVengefulBloodlord', en: "Sorin, Vengeful Bloodlord", de: "Sorin, rachsüchtiger Blutfürst", colors: ['W', 'B'], loyalty: 4, set: 'war' },
  { id: 'tamiyoCollectorOfTales', en: "Tamiyo, Collector of Tales", de: "Tamiyo die Geschichtensammlerin", colors: ['U', 'G'], loyalty: 5, set: 'war' },
  { id: 'teferiTimeRaveler', en: "Teferi, Time Raveler", de: "Teferi der Zeitweisende", colors: ['W', 'U'], loyalty: 4, set: 'war' },
  { id: 'angrathCaptainOfChaos', en: "Angrath, Captain of Chaos", de: "Angrath, Kapitän der Verdammnis", colors: ['B', 'R'], loyalty: 5, set: 'war' },
  { id: 'ashiokDreamRender', en: "Ashiok, Dream Render", de: "Ashiok die Traumverzerrung", colors: ['U', 'B'], loyalty: 5, set: 'war' },
  { id: 'dovinHandOfControl', en: "Dovin, Hand of Control", de: "Dovin, Hand der Kontrolle", colors: ['W', 'U'], loyalty: 5, set: 'war' },
  { id: 'huatliTheSunsHeart', en: "Huatli, the Sun's Heart", de: "Huatli, Herz der Sonne", colors: ['W', 'G'], loyalty: 7, set: 'war' },
  { id: 'kayaBaneOfTheDead', en: "Kaya, Bane of the Dead", de: "Kaya, Verdammnis der Toten", colors: ['W', 'B'], loyalty: 7, set: 'war' },
  { id: 'kioraBehemothBeckoner', en: "Kiora, Behemoth Beckoner", de: "Kiora die Behemothruferin", colors: ['U', 'G'], loyalty: 7, set: 'war' },
  { id: 'nahiriStormOfStone', en: "Nahiri, Storm of Stone", de: "Nahiri, Sturm aus Stein", colors: ['W', 'R'], loyalty: 6, set: 'war' },
  { id: 'saheeliSublimeArtificer', en: "Saheeli, Sublime Artificer", de: "Saheeli, vollendete Handwerkerin", colors: ['U', 'R'], loyalty: 5, set: 'war' },
  { id: 'samutTyrantSmasher', en: "Samut, Tyrant Smasher", de: "Samut Tyrannentod", colors: ['R', 'G'], loyalty: 5, set: 'war' },
  { id: 'vraskaSwarmsEminence', en: "Vraska, Swarm's Eminence", de: "Vraska, Eminenz des Schwarms", colors: ['B', 'G'], loyalty: 5, set: 'war' },
  { id: 'gideonTheOathsworn', en: "Gideon, the Oathsworn", de: "Gideon der Eidgebundene", colors: ['W'], loyalty: 4, set: 'war' },
  { id: 'jaceArcaneStrategist', en: "Jace, Arcane Strategist", de: "Jace, arkaner Stratege", colors: ['U'], loyalty: 4, set: 'war' },
  { id: 'tezzeretMasterOfTheBridge', en: "Tezzeret, Master of the Bridge", de: "Tezzeret, Herr der Weltenbrücke", colors: ['U', 'B'], loyalty: 5, set: 'war' },
  { id: 'ajaniGoldmane', en: "Ajani Goldmane", de: "Ajani Goldmähne", colors: ['W'], loyalty: 4 },
  { id: 'ajaniVengeant', en: "Ajani Vengeant", de: "Ajani der Rächer", colors: ['W', 'R'], loyalty: 3 },
  { id: 'ashiokNightmareWeaver', en: "Ashiok, Nightmare Weaver", de: "Ashiok der Albtraumweber", colors: ['U', 'B'], loyalty: 3 },
  { id: 'chandraNalaar', en: "Chandra Nalaar", de: "Chandra Nalaar", colors: ['R'], loyalty: 6 },
  { id: 'chandraTorchOfDefiance', en: "Chandra, Torch of Defiance", de: "Chandra, Fackel des Widerstands", colors: ['R'], loyalty: 4 },
  { id: 'darettiScrapSavant', en: "Daretti, Scrap Savant", de: "Daretti der Schrottkundige", colors: ['R'], loyalty: 3 },
  { id: 'elspethKnighterrant', en: "Elspeth, Knight-Errant", de: "Elspeth, fahrende Ritterin", colors: ['W'], loyalty: 4 },
  { id: 'elspethSunsChampion', en: "Elspeth, Sun's Champion", de: "Elspeth, Auserwählte der Sonne", colors: ['W'], loyalty: 4 },
  { id: 'freyaliseLlanowarsFury', en: "Freyalise, Llanowar's Fury", de: "Freyalise, Llanowars Zorn", colors: ['G'], loyalty: 3 },
  { id: 'garrukPrimalHunter', en: "Garruk, Primal Hunter", de: "Garruk der Urjäger", colors: ['G'], loyalty: 3 },
  { id: 'garrukWildspeaker', en: "Garruk Wildspeaker", de: "Garruk Wildsprecher", colors: ['G'], loyalty: 3 },
  { id: 'gideonAllyOfZendikar', en: "Gideon, Ally of Zendikar", de: "Gideon, Verbündeter von Zendikar", colors: ['W'], loyalty: 4 },
  { id: 'gideonJura', en: "Gideon Jura", de: "Gideon Jura", colors: ['W'], loyalty: 6 },
  { id: 'jaceBeleren', en: "Jace Beleren", de: "Jace Beleren", colors: ['U'], loyalty: 3 },
  { id: 'jaceTheMindSculptor', en: "Jace, the Mind Sculptor", de: "Jace, der Gedankenformer", colors: ['U'], loyalty: 3 },
  { id: 'karnLiberated', en: "Karn Liberated", de: "Karn der Befreite", colors: [], loyalty: 6 },
  { id: 'kioraTheCrashingWave', en: "Kiora, the Crashing Wave", de: "Kiora, die brandende Welle", colors: ['U', 'G'], loyalty: 2 },
  { id: 'lilianaOfTheVeil', en: "Liliana of the Veil", de: "Liliana mit Schleier", colors: ['B'], loyalty: 3 },
  { id: 'lilianaTheLastHope', en: "Liliana, the Last Hope", de: "Liliana, die letzte Hoffnung", colors: ['B'], loyalty: 3 },
  { id: 'nahiriTheHarbinger', en: "Nahiri, the Harbinger", de: "Nahiri, Vorbotin des Unheils", colors: ['W', 'R'], loyalty: 4 },
  { id: 'nicolBolasPlaneswalker', en: "Nicol Bolas, Planeswalker", de: "Planeswalker Nicol Bolas", colors: ['U', 'B', 'R'], loyalty: 5 },
  { id: 'nissaVoiceOfZendikar', en: "Nissa, Voice of Zendikar", de: "Nissa, Stimme Zendikars", colors: ['G'], loyalty: 3 },
  { id: 'okoThiefOfCrowns', en: "Oko, Thief of Crowns", de: "Oko, Dieb der Kronen", colors: ['U', 'G'], loyalty: 4 },
  { id: 'ralZarek', en: "Ral Zarek", de: "Ral Zarek", colors: ['U', 'R'], loyalty: 4 },
  { id: 'saheeliRai', en: "Saheeli Rai", de: "Saheeli Rai", colors: ['U', 'R'], loyalty: 3 },
  { id: 'sarkhanVol', en: "Sarkhan Vol", de: "Sarkhan Vol", colors: ['R', 'G'], loyalty: 4 },
  { id: 'sorinLordOfInnistrad', en: "Sorin, Lord of Innistrad", de: "Sorin, Fürst von Innistrad", colors: ['W', 'B'], loyalty: 3 },
  { id: 'sorinMarkov', en: "Sorin Markov", de: "Sorin Markov", colors: ['B'], loyalty: 4 },
  { id: 'tamiyoTheMoonSage', en: "Tamiyo, the Moon Sage", de: "Tamiyo die Mondweise", colors: ['U'], loyalty: 4 },
  { id: 'teferiHeroOfDominaria', en: "Teferi, Hero of Dominaria", de: "Teferi, Held Dominarias", colors: ['W', 'U'], loyalty: 4 },
  { id: 'tezzeretAgentOfBolas', en: "Tezzeret, Agent of Bolas", de: "Tezzeret, Bolas' Agent", colors: ['U', 'B'], loyalty: 3 },
  { id: 'uginTheSpiritDragon', en: "Ugin, the Spirit Dragon", de: "Ugin der Geisterdrache", colors: [], loyalty: 7 },
  { id: 'vivienReid', en: "Vivien Reid", de: "Vivien Reid", colors: ['G'], loyalty: 5 },
  { id: 'vraskaGolgariQueen', en: "Vraska, Golgari Queen", de: "Vraska, Königin der Golgari", colors: ['B', 'G'], loyalty: 4 },
  { id: 'wrennAndSix', en: "Wrenn and Six", de: "Wrenn und Sechs", colors: ['R', 'G'], loyalty: 3 },
];

export const PW_PREFIX = 'pw.';

/** Card name for a planeswalker type key ('pw.<id>'), or undefined if unknown. */
export function planeswalkerName(key: string, lang: 'de' | 'en'): string | undefined {
  if (!key.startsWith(PW_PREFIX)) return undefined;
  const p = PLANESWALKERS.find((x) => x.id === key.slice(PW_PREFIX.length));
  return p ? p[lang] : undefined;
}
