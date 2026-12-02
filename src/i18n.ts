export type Lang = 'de' | 'en';

const de = {
  'app.title': 'MTG Life Counter',
  'player.default': 'Spieler {n}',
  'counter.poison': 'Gift',
  'counter.energy': 'Energie',
  'counter.experience': 'Erfahrung',
  'counter.loyalty': 'Loyalität',
  'counter.storm': 'Sturm',
  'counter.treasure': 'Schätze',
  'counter.tokens': 'Spielsteine',
  'counter.plus1': '+1/+1-Marken',
  'counter.manaW': 'Mana Weiß',
  'counter.manaU': 'Mana Blau',
  'counter.manaB': 'Mana Schwarz',
  'counter.manaR': 'Mana Rot',
  'counter.manaG': 'Mana Grün',
  'counter.manaC': 'Mana farblos',
  'life': 'Leben',
  'menu.title': 'Menü',
  'menu.newGame': 'Neues Spiel',
  'menu.restart': 'Neustart (gleiche Spieler)',
  'menu.history': 'Verlauf',
  'menu.undo': 'Rückgängig',
  'menu.tools': 'Würfel · Münze · Startspieler',
  'menu.language': 'English',
  'menu.fullscreen': 'Vollbild',
  'menu.close': 'Schließen',
  'setup.title': 'Neues Spiel',
  'setup.players': 'Spieler',
  'setup.life': 'Startleben',
  'setup.custom': 'Frei',
  'setup.names': 'Namen und Farben',
  'setup.start': 'Spiel starten',
  'setup.cancel': 'Abbrechen',
  'confirm.restart': 'Laufendes Spiel beenden und neu starten?',
  'history.title': 'Verlauf',
  'history.empty': 'Noch keine Einträge.',
  'history.added': '{player}: {counter} hinzugefügt',
  'history.removed': '{player}: {counter} entfernt',
  'counters.title': 'Zähler für {player}',
  'counters.active': 'Aktiv – antippen zum Entfernen',
  'counters.available': 'Hinzufügen',
  'counters.none': 'Keine Zähler aktiv.',
  'counters.custom': 'Eigener Zähler',
  'counters.customName': 'Name',
  'counters.customSymbol': 'Symbol/Emoji',
  'counters.customStart': 'Startwert',
  'counters.customLethal': 'Verloren bei (optional)',
  'counters.customNegative': 'Negative Werte erlauben',
  'counters.customCreate': 'Anlegen und hinzufügen',
  'counters.back': 'Zurück zu Leben',
  'tools.title': 'Werkzeuge',
  'tools.die': 'W{sides}',
  'tools.coin': 'Münze',
  'tools.first': 'Startspieler',
  'tools.heads': 'Kopf',
  'tools.tails': 'Zahl',
  'info.die': 'W{sides}: {result}',
  'info.coin': 'Münze: {result}',
  'info.first': 'Startspieler: {player}',
  'defeated': 'besiegt',
  'storage.failed': 'Spielstand konnte nicht gespeichert werden.',
  'rename.title': 'Spieler bearbeiten',
  'rename.save': 'Speichern',
  'menu.addPlayer': 'Spieler hinzufügen',
  'menu.removePlayer': 'Spieler entfernen',
  'remove.title': 'Spieler entfernen',
  'remove.confirm': '{player} aus dem Spiel entfernen? (Rückgängig möglich)',
  'history.playerAdded': '{player} ist dem Spiel beigetreten',
  'history.playerRemoved': '{player} wurde entfernt',
} as const;

export type TKey = keyof typeof de;

const en: Record<TKey, string> = {
  'app.title': 'MTG Life Counter',
  'player.default': 'Player {n}',
  'counter.poison': 'Poison',
  'counter.energy': 'Energy',
  'counter.experience': 'Experience',
  'counter.loyalty': 'Loyalty',
  'counter.storm': 'Storm',
  'counter.treasure': 'Treasure',
  'counter.tokens': 'Tokens',
  'counter.plus1': '+1/+1 counters',
  'counter.manaW': 'White mana',
  'counter.manaU': 'Blue mana',
  'counter.manaB': 'Black mana',
  'counter.manaR': 'Red mana',
  'counter.manaG': 'Green mana',
  'counter.manaC': 'Colorless mana',
  'life': 'Life',
  'menu.title': 'Menu',
  'menu.newGame': 'New game',
  'menu.restart': 'Restart (same players)',
  'menu.history': 'History',
  'menu.undo': 'Undo',
  'menu.tools': 'Dice · Coin · First player',
  'menu.language': 'Deutsch',
  'menu.fullscreen': 'Fullscreen',
  'menu.close': 'Close',
  'setup.title': 'New game',
  'setup.players': 'Players',
  'setup.life': 'Starting life',
  'setup.custom': 'Custom',
  'setup.names': 'Names and colors',
  'setup.start': 'Start game',
  'setup.cancel': 'Cancel',
  'confirm.restart': 'End the current game and restart?',
  'history.title': 'History',
  'history.empty': 'No entries yet.',
  'history.added': '{player}: added {counter}',
  'history.removed': '{player}: removed {counter}',
  'counters.title': 'Counters for {player}',
  'counters.active': 'Active – tap to remove',
  'counters.available': 'Add',
  'counters.none': 'No active counters.',
  'counters.custom': 'Custom counter',
  'counters.customName': 'Name',
  'counters.customSymbol': 'Symbol/emoji',
  'counters.customStart': 'Start value',
  'counters.customLethal': 'Lose at (optional)',
  'counters.customNegative': 'Allow negative values',
  'counters.customCreate': 'Create and add',
  'counters.back': 'Back to life',
  'tools.title': 'Tools',
  'tools.die': 'D{sides}',
  'tools.coin': 'Coin',
  'tools.first': 'First player',
  'tools.heads': 'Heads',
  'tools.tails': 'Tails',
  'info.die': 'D{sides}: {result}',
  'info.coin': 'Coin: {result}',
  'info.first': 'First player: {player}',
  'defeated': 'defeated',
  'storage.failed': 'Could not save the game.',
  'rename.title': 'Edit player',
  'rename.save': 'Save',
  'menu.addPlayer': 'Add player',
  'menu.removePlayer': 'Remove player',
  'remove.title': 'Remove player',
  'remove.confirm': 'Remove {player} from the game? (can be undone)',
  'history.playerAdded': '{player} joined the game',
  'history.playerRemoved': '{player} was removed',
};

const dicts: Record<Lang, Record<TKey, string>> = { de, en };

let current: Lang = 'de';

export function detectLang(navigatorLang: string | undefined): Lang {
  return navigatorLang?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

export function setLang(lang: Lang): void {
  current = lang;
  document.documentElement.lang = lang;
}

export function getLang(): Lang {
  return current;
}

export function isTKey(key: string): key is TKey {
  return key in de;
}

export function t(key: TKey, params: Record<string, string | number> = {}): string {
  return dicts[current][key].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}
