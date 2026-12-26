// Browser check against a running preview (npm run build && npx vite preview --port 4173).
// Usage: node tests/e2e.cjs [baseUrl] [screenshotDir]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const base = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3] || null;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'de-DE', deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());

  const value = (p) => page.locator(`.panel[data-player="${p}"] .value`).innerText();
  const zone = (p, z) => page.locator(`.panel[data-player="${p}"] .zone-${z}`);
  const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  const steps = [];
  const ok = (s) => steps.push(s);

  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.panel');

  // default: 2 players at 20
  assert.equal(await page.locator('.panel').count(), 2);
  assert.equal(await value('p1'), '20');
  assert.equal(await value('p2'), '20');
  ok('Start: 2 Spieler mit 20');

  // taps
  for (let i = 0; i < 3; i++) await zone('p1', 'plus').click();
  assert.equal(await value('p1'), '23');
  assert.equal(await page.locator('.panel[data-player="p1"] .delta').innerText(), '+3');
  await zone('p2', 'minus').click();
  assert.equal(await value('p2'), '19');
  ok('Tippen: +3 / −1, Zwischensumme sichtbar');
  await shot('01-zwei-spieler');

  // hold repeats
  const box = await zone('p1', 'minus').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  const afterHold = Number(await value('p1'));
  assert.ok(afterHold <= 23 - 5, `hold should repeat, got ${afterHold}`);
  const stable = await value('p1');
  await page.waitForTimeout(400);
  assert.equal(await value('p1'), stable, 'value must stop changing after release');
  ok(`Halten: wiederholt (23 → ${afterHold}) und stoppt beim Loslassen`);

  // history: [p1 +3 (merged taps), p2 −1, p1 hold (merged)] -> undo three times in reverse order
  await page.waitForTimeout(1600);
  await page.locator('.hub').click();
  const undoBtn = page.getByRole('button', { name: /Rückgängig/ });
  await undoBtn.click();
  assert.equal(await value('p1'), '23', 'first undo reverts the whole hold');
  assert.equal(await value('p2'), '19');
  await undoBtn.click();
  assert.equal(await value('p2'), '20', 'second undo reverts p2');
  await undoBtn.click();
  assert.equal(await value('p1'), '20', 'third undo reverts the merged taps');
  assert.ok(await undoBtn.isDisabled(), 'nothing left to undo');
  await page.locator('.overlay').last().locator('.close-btn').click();
  ok('Undo: 3 Schritte in umgekehrter Reihenfolge, Halten und Tipps je als ein Schritt');
  await zone('p2', 'minus').click();
  assert.equal(await value('p2'), '19');

  // counters: add poison to p1, select it, reach 10 -> defeated
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await page.locator('.overlay .tab', { hasText: 'Zähler' }).click();
  await page.locator('.overlay .card', { hasText: 'Gift' }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  await page.locator('.panel[data-player="p1"] .chip[data-key="poison"]').click();
  assert.match(await page.locator('.panel[data-player="p1"] .value-label').innerText(), /Gift/);
  for (let i = 0; i < 10; i++) await zone('p1', 'plus').click();
  assert.equal(await value('p1'), '10');
  assert.ok(await page.locator('.panel[data-player="p1"]').evaluate((e) => e.classList.contains('is-out')));
  assert.match(await page.locator('.game-over').innerText(), /Spieler 2 gewinnt/);
  ok('Zähler: Gift hinzugefügt, als Hauptwert gewählt, bei 10 automatisch ausgeschieden, Spielende angezeigt');
  await shot('02-gift-ausgeschieden');
  await page.locator('.game-over').getByRole('button', { name: /Rückgängig/ }).click();
  assert.equal(await page.locator('.game-over').count(), 0);
  assert.ok(await page.locator('.panel[data-player="p1"]').evaluate((e) => !e.classList.contains('is-out') && e.classList.contains('is-defeated')));
  ok('Rückgängig auf der Siegerkarte: Spieler zurück, Spiel läuft weiter');
  await page.locator('.panel[data-player="p1"] .chip[data-key="life"]').click();
  assert.equal(await value('p1'), '20');

  // custom counter
  await page.locator('.panel[data-player="p2"] .chip-add').click();
  await page.locator('.overlay .tab', { hasText: 'Zähler' }).click();
  await page.locator('.overlay .card', { hasText: 'Eigener Zähler' }).click();
  const cf = page.locator('.overlay').last().locator('.field input');
  await cf.nth(0).fill('Rad');
  await cf.nth(1).fill('R');
  await cf.nth(2).fill('2');
  await page.getByRole('button', { name: /Anlegen/ }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await page.locator('.panel[data-player="p2"] .chip[data-key="custom1"] .chip-val').innerText(), '2');
  ok('Eigener Zähler: angelegt mit Startwert 2');
  await page.locator('.panel[data-player="p2"] .chip[data-key="custom1"]').click();
  await page.locator('.panel[data-player="p2"] .value-edit').click();
  const ef = page.locator('.overlay').last().locator('.field input');
  assert.equal(await ef.nth(0).inputValue(), 'Rad', 'editor prefilled');
  await ef.nth(0).fill('Rad2');
  await page.getByRole('button', { name: 'Speichern' }).click();
  assert.match(await page.locator('.panel[data-player="p2"] .value-label').innerText(), /Rad2/);
  assert.equal(await value('p2'), '2', 'value unchanged');
  await page.locator('.panel[data-player="p2"] .chip[data-key="life"]').click();
  ok('Stift am eigenen Zähler: Name geändert, Wert bleibt');

  // tools
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Würfel/ }).click();
  await page.getByRole('button', { name: 'W20' }).click();
  const roll = await page.locator('.tool-result').innerText();
  const m = roll.match(/^W20: (\d+)$/);
  assert.ok(m && +m[1] >= 1 && +m[1] <= 20, `roll ${roll}`);
  await page.getByRole('button', { name: /Münze/ }).click();
  assert.match(await page.locator('.tool-result').innerText(), /^Münze: (Kopf|Zahl)$/);
  await page.getByRole('button', { name: /Startspieler/ }).click();
  assert.match(await page.locator('.tool-result').innerText(), /^Startspieler: /);
  ok(`Werkzeuge: ${roll}, Münze, Startspieler`);
  await shot('03-werkzeuge');
  await page.locator('.overlay').last().locator('.close-btn').click();

  // history lists entries
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Verlauf/ }).click();
  const items = await page.locator('.history li').count();
  assert.ok(items >= 5, `history items ${items}`);
  ok(`Verlauf: ${items} Einträge`);
  await shot('04-verlauf');
  await page.locator('.overlay').last().locator('.close-btn').click();

  // persistence
  const before = [await value('p1'), await value('p2')];
  await page.reload();
  await page.waitForSelector('.panel');
  assert.deepEqual([await value('p1'), await value('p2')], before);
  ok('Speichern: Stand übersteht Neuladen');

  // add a player during the game: others keep their values
  const keep = [await value('p1'), await value('p2')];
  await page.locator('.hub').click();
  await page.locator('.overlay .card', { hasText: 'Spieler verwalten' }).click();
  await page.locator('.overlay').last().locator('.card', { hasText: 'Spieler hinzufügen' }).click();
  await page.locator('.overlay').last().locator('.ghost-btn').click();
  assert.equal(await page.locator('.overlay').count(), 0, 'all windows closed');
  assert.equal(await page.locator('.panel').count(), 3);
  assert.deepEqual([await value('p1'), await value('p2')], keep);
  assert.equal(await value('p3'), '20');
  assert.equal(await page.locator('.panel[data-player="p3"] .name').innerText(), 'Spieler 3');
  ok('Spieler hinzufügen mitten im Spiel: andere behalten ihren Stand, neuer mit Startleben');
  await shot('07-spieler-hinzugefuegt');

  // remove a player and undo it
  await page.locator('.hub').click();
  await page.locator('.overlay .card', { hasText: 'Spieler verwalten' }).click();
  await page.locator('.overlay').last().locator('.card', { hasText: 'Spieler 2' }).click();
  await page.locator('.overlay').last().locator('.ghost-btn').click();
  assert.equal(await page.locator('.panel').count(), 2);
  assert.equal(await page.locator('.panel[data-player="p2"]').count(), 0);
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Rückgängig/ }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await page.locator('.panel').count(), 3);
  assert.equal(await value('p2'), keep[1]);
  ok('Spieler entfernen und per Rückgängig mit allen Werten zurückholen');

  // name pill: short tap = rename sheet
  await page.locator('.panel[data-player="p1"] .name').click();
  assert.ok(await page.locator('.overlay h2', { hasText: 'Spieler bearbeiten' }).isVisible());
  await page.locator('.overlay').last().locator('.close-btn').click();

  // long press on name -> player menu -> move p1 onto the seat of p3; others shift
  const seatOf = (p) => page.locator(`.seat:has(.panel[data-player="${p}"])`).getAttribute('data-index');
  assert.equal(await seatOf('p1'), '0');
  const nb = await page.locator('.panel[data-player="p1"] .name').boundingBox();
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.getByRole('button', { name: /Verschieben/ }).click();
  assert.ok(await page.locator('.move-layer').isVisible());
  const from = await page.locator('.seat[data-index="0"]').boundingBox();
  const to = await page.locator('.seat[data-index="2"]').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await shot('08-verschieben');
  await page.mouse.up();
  assert.equal(await page.locator('.move-layer').count(), 0);
  assert.equal(await seatOf('p1'), '2');
  assert.equal(await seatOf('p2'), '0');
  assert.equal(await seatOf('p3'), '1');
  assert.deepEqual([await value('p1'), await value('p2')], keep);
  ok('Namensschild halten → Verschieben: Spieler auf Platz 3 gezogen, andere rücken nach, Werte bleiben');
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Rückgängig/ }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await seatOf('p1'), '0');
  ok('Verschieben rückgängig gemacht');

  // long press -> delete
  const nb2 = await page.locator('.panel[data-player="p3"] .name').boundingBox();
  await page.mouse.move(nb2.x + nb2.width / 2, nb2.y + nb2.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.getByRole('button', { name: /Löschen/ }).click();
  assert.equal(await page.locator('.panel').count(), 2);
  ok('Namensschild halten → Löschen');

  // ---- elimination, protection, declared win, statistics ----
  await page.evaluate(() => localStorage.removeItem('mtglc:stats:v1'));
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Neues Spiel/ }).click();
  await page.locator('.overlay .seg').nth(0).getByRole('button', { name: '3', exact: true }).click();
  await page.locator('.overlay .seg').nth(1).getByRole('button', { name: '20', exact: true }).click();
  const nameInputs = page.locator('.overlay .names input');
  await nameInputs.nth(0).fill('Anna');
  await nameInputs.nth(1).fill('Ben');
  await nameInputs.nth(2).fill('Cem');
  await page.getByRole('button', { name: /Spiel starten/ }).click();
  const hold = async (p, ms) => {
    const b = await zone(p, 'minus').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  const longPressName = async (p) => {
    const b = await page.locator(`.panel[data-player="${p}"] .name`).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
  };
  const isOut = (p) => page.locator(`.panel[data-player="${p}"]`).evaluate((e) => e.classList.contains('is-out'));

  // protection: Anna does not go out at 0
  await longPressName('p1');
  assert.equal(await page.locator('.overlay .card', { hasText: 'Schutz' }).locator('.switch.on').count(), 0);
  await page.locator('.overlay .card', { hasText: 'Schutz' }).click();
  assert.equal(await page.locator('.panel[data-player="p1"] .name svg[data-icon="protect"]').count(), 1, 'shield icon on name');
  await hold('p1', 3200);
  assert.ok(Number(await value('p1')) <= 0, 'life should be at or below 0');
  assert.equal(await isOut('p1'), false);
  ok('Schutz: Spieler bleibt bei 0 Leben im Spiel');
  await longPressName('p1');
  assert.equal(await page.locator('.overlay .card', { hasText: 'Schutz' }).locator('.switch.on').count(), 1, 'switch shows protection on');
  await page.locator('.overlay .card', { hasText: 'Schutz' }).click();
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Rückgängig/ }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await value('p1'), '20');

  // automatic elimination at 0, quick undo on the field, then out again with eliminator
  await hold('p3', 3200);
  assert.equal(await isOut('p3'), true);
  assert.equal(await page.locator('.panel[data-player="p3"] .value').evaluate((e) => e.textContent), '0', 'life frozen at 0 after elimination');
  assert.ok(await page.locator('.panel[data-player="p3"] .out-undo').isVisible());
  assert.match(await page.locator('.panel[data-player="p3"] .out-place').innerText(), /Platz 3/);
  await shot('09-ausgeschieden');
  await page.locator('.panel[data-player="p3"] .out-undo').click();
  assert.equal(await isOut('p3'), false);
  ok('Automatisch ausgeschieden bei 0, Rückgängig-Knopf im Feld holt zurück');
  await longPressName('p3');
  await page.getByRole('button', { name: /Aufgeben/ }).click();
  assert.equal(await isOut('p3'), true);
  await page.locator('.panel[data-player="p3"] .by-chip', { hasText: 'Ben' }).click();
  // quick undo disappears after another life change
  await zone('p1', 'minus').click();
  assert.equal(await page.locator('.panel[data-player="p3"] .out-undo').isVisible(), false);
  ok('Aufgeben über Namensschild, Besieger gewählt, Rückgängig-Knopf verschwindet nach nächster Änderung');

  // revive via menu, then concede again
  await page.locator('.hub').click();
  await page.locator('.overlay .card', { hasText: 'Spieler verwalten' }).click();
  await page.locator('.overlay').last().locator('.card', { hasText: /Cem\s*Platz/ }).click();
  await page.locator('.overlay').last().locator('.ghost-btn').click();
  assert.equal(await isOut('p3'), false);
  ok('Spieler zurückholen über das Menü');
  await longPressName('p3');
  await page.getByRole('button', { name: /Aufgeben/ }).click();
  await page.locator('.panel[data-player="p3"] .by-chip', { hasText: 'Ben' }).click();

  // Ben declares a win -> game over, stats recorded
  await longPressName('p2');
  await page.getByRole('button', { name: /Sieg erklären/ }).click();
  assert.match(await page.locator('.game-over').innerText(), /Ben gewinnt/);
  await shot('10-sieger');
  await page.locator('.game-over').getByRole('button', { name: /Statistik/ }).click();
  const rowText = async (n) => page.locator('table.stats tr.stats-row', { hasText: n }).innerText();
  assert.match(await rowText('Ben'), /Ben\s+1\s+1\s+0\s+0\s+100 %\s+1,0/);
  assert.match(await rowText('Anna'), /Anna\s+1\s+0\s+1\s+0\s+0 %\s+2,0/);
  assert.match(await rowText('Cem'), /Cem\s+1\s+0\s+1\s+0\s+0 %\s+3,0/);
  await page.locator('table.stats tr.stats-row', { hasText: 'Ben' }).click();
  assert.match(await page.locator('.stats-detail').innerText(), /Hat besiegt: Anna 1×, Cem 1×/);
  assert.match(await page.locator('.history li').first().innerText(), /1\. Ben · 2\. Anna · 3\. Cem/);
  await shot('11-statistik');
  ok('Sieg erklären → Spielende; Statistik: Siege/Niederlagen/Quote/Ø Platz, Besiegte, letzte Spiele');

  // export produces a file with the game
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportieren/ }).click()]);
  const fs = require('node:fs');
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  assert.equal(exported.games.length, 1);
  ok('Export: JSON-Datei mit dem Spiel');
  await page.locator('.overlay').last().locator('.close-btn').click();

  // restart: game-over card gone, stats keep the finished game
  await page.locator('.game-over').getByRole('button', { name: /Neustart/ }).click();
  assert.equal(await page.locator('.game-over').count(), 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mtglc:stats:v1')).games.length), 1);
  ok('Neustart nach Spielende, Statistik bleibt erhalten');

  // ---- tokens ----
  await page.evaluate(() => localStorage.removeItem('mtglc:tokens:v1'));
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  const sugg = page.locator('.overlay .token-row');
  assert.equal(await sugg.count(), 8, '4 favourites + 4 frequent');
  const favTexts = (await sugg.allInnerTexts()).slice(0, 4).map((x) => x.replace(/\s+/g, ' '));
  assert.deepEqual(
    favTexts.map((x) => x.split(' · ').slice(0, 2).join(' · ')),
    ['Elfenkrieger 1/1 · Grün', 'Vampir 1/1 · Weiß', 'Remasuri 1/1 · Weiß', 'Goblin 1/1 · Rot'],
    'default favourites',
  );
  assert.match(favTexts[1], /Lebensverknüpfung/);
  assert.equal(await page.locator('.overlay .fav-btn.on').count(), 4);
  ok('Standard-Favoriten: Elfenkrieger grün, Vampir weiß mit Lebensverknüpfung, Remasuri weiß, Goblin rot (je 1/1)');
  // search
  await page.locator('.overlay .token-search').fill('flug');
  const flyers = await page.locator('.overlay .token-row').allInnerTexts();
  assert.ok(flyers.length >= 5 && flyers.every((x) => /Flugfähigkeit/.test(x)), flyers.join(' | '));
  await page.locator('.overlay .token-search').fill('remasuri');
  assert.equal(await page.locator('.overlay .token-row').count(), 1);
  await page.locator('.overlay .token-search').fill('qqq');
  assert.match(await page.locator('.overlay .token-results').innerText(), /Kein Spielstein gefunden/);
  await page.locator('.overlay .token-search').fill('');
  // favourite toggles: star the Soldier, unstar it again
  const soldierRow = page.locator('.overlay .token-row', { hasText: 'Soldat' }).first();
  await soldierRow.locator('.fav-btn').click();
  assert.equal(await page.locator('.overlay .fav-btn.on').count(), 5);
  assert.match((await sugg.allInnerTexts())[4], /Soldat/, 'new favourite at the end of the favourites');
  await page.locator('.overlay .token-row', { hasText: 'Soldat' }).first().locator('.fav-btn').click();
  assert.equal(await page.locator('.overlay .fav-btn.on').count(), 4);
  ok('Suche (Fähigkeit, Name, kein Treffer) und Favorit setzen/entfernen');
  // planeswalker counter: pick colour and starting loyalty; two walkers stay separate tiles
  const addWalker = async (color, ups) => {
    await page.locator('.overlay .card', { hasText: 'Planeswalker-Zähler' }).first().click();
    await page.locator('.overlay .seg-btn', { hasText: color }).click();
    for (let i = 0; i < ups; i++) await page.locator('.overlay .stepper .seg-btn', { hasText: '+' }).click();
    await page.locator('.overlay .primary', { hasText: 'Hinzufügen' }).click();
  };
  await addWalker('Weiß', 1);
  assert.equal(await value('p1'), '4', 'starts at chosen loyalty (3 + 1)');
  assert.match(await page.locator('.panel[data-player="p1"] .value-label').innerText(), /Planeswalker/);
  await zone('p1', 'plus').click();
  assert.equal(await value('p1'), '5');
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await shot('13-planeswalker-zaehler');
  await addWalker('Rot', 0);
  assert.equal(await value('p1'), '3');
  const walkers = page.locator('.panel[data-player="p1"] .chip[data-key^="tok"]');
  assert.equal(await walkers.count(), 1, 'first walker is now a tile');
  assert.match(await walkers.innerText(), /^\s*5\s*Planesw/, 'tile shows loyalty without ×');
  await shot('14-planeswalker-feld');
  await page.locator('.hub').click();
  const undoPw = page.getByRole('button', { name: /Rückgängig/ });
  for (let i = 0; i < 3; i++) await undoPw.click(); // red walker, +1, white walker
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await page.locator('.panel[data-player="p1"] .chip[data-key^="tok"]').count(), 0);
  assert.equal(await page.locator('.panel[data-player="p1"] .value-label').innerText(), '', 'back to life');
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  ok('Planeswalker-Zähler: Farbe und Start-Loyalität wählbar, +1 zählt, zweiter Planeswalker eigene Kachel ohne ×; Rückgängig räumt auf');
  await page.locator('.overlay .token-row', { hasText: /Vampir[\s\S]*Schwarz/ }).locator('.card').click();
  const vamp = page.locator('.panel[data-player="p1"] .chip[data-key^="tok"]');
  assert.equal(await vamp.count(), 1);
  assert.match(await vamp.innerText(), /×1\s*1\/1 Vampir/);
  await vamp.click();
  await zone('p1', 'plus').click();
  assert.equal(await value('p1'), '2');
  assert.match(await page.locator('.panel[data-player="p1"] .value-label').innerText(), /Vampir 1\/1/);
  ok('Spielstein-Vorschlag gewählt: Chip mit Anzahl, als Hauptwert zählbar');
  await page.locator('.panel[data-player="p1"] .chip[data-key="life"]').click();

  // customize the Goblin preset: add haste; preset itself stays unchanged
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await page.locator('.overlay .token-row', { hasText: 'Goblin' }).locator('.icon-btn:not(.fav-btn)').click();
  await page.locator('.overlay .tile', { hasText: 'Eile' }).click();
  assert.match(await page.locator('.overlay .name-sugg').innerText(), /Goblin 1\/1 · Eile/);
  assert.equal(await page.locator('.overlay input.text').last().getAttribute('placeholder'), 'Goblin 1/1 · Eile');
  await shot('12-spielstein-editor');
  await page.locator('.overlay .primary', { hasText: 'Hinzufügen' }).click();
  assert.match(await page.locator('.panel[data-player="p1"] .value-label').innerText(), /Goblin 1\/1 · Eile/);
  assert.equal(await page.locator('.panel[data-player="p1"] .chip[data-key^="tok"]').count(), 1); // vampire chip (goblin is main value)
  ok('Vorschlag angepasst (Goblin + Eile): Namensvorschlag aus Typ, Werten und Fähigkeit');
  // pencil on the focused token: edit it in place (colourless artifact creature), then back to red
  {
    const P1 = '.panel[data-player="p1"]';
    const gob = () => page.evaluate(() => JSON.parse(localStorage.getItem('mtglc:game:v1')).customTypes.find((c) => c.token && c.token.type === 'Goblin').token);
    await page.locator(`${P1} .value-edit`).click();
    assert.match(await page.locator('.overlay .sheet').last().innerText(), /Spielstein bearbeiten/);
    await page.locator('.overlay .seg-btn', { hasText: 'Farblos' }).click();
    await page.locator('.overlay .seg-btn', { hasText: 'Artefakt' }).last().click();
    assert.match(await page.locator('.overlay .name-sugg').innerText(), /farblos Artefaktkreatur|Farblos Artefaktkreatur|Goblin/);
    await page.locator('.overlay .primary', { hasText: 'Speichern' }).click();
    let g = await gob();
    assert.deepEqual([g.colors, g.artifact], [[], true], 'colourless artifact creature saved: ' + JSON.stringify(g));
    assert.equal(await value('p1'), '1', 'count unchanged');
    assert.equal(await page.locator(`${P1} .chip[data-key^="tok"]`).count(), 1, 'no new token group');
    await page.locator(`${P1} .value-edit`).click();
    await page.locator('.overlay .seg-btn', { hasText: 'Artefakt' }).last().click();
    await page.locator('.overlay .seg-btn', { hasText: 'Rot' }).click();
    await page.locator('.overlay .primary', { hasText: 'Speichern' }).click();
    g = await gob();
    assert.deepEqual([g.colors, !!g.artifact], [['R'], false]);
    ok('Stift am Spielstein: bearbeitet an Ort und Stelle (farblos + Artefakt, zurück auf Rot), Anzahl bleibt');
  }
  await page.locator('.panel[data-player="p1"] .chip[data-key="life"]').click();
  // colours: tokens in their Magic colours, poison green, white/black split, player colour for the field
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await page.locator('.overlay .tab', { hasText: 'Zähler' }).click();
  await page.locator('.overlay .card', { hasText: 'Gift' }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await page.locator('.overlay .token-row', { hasText: /Vampir[\s\S]*Schwarz/ }).locator('.icon-btn:not(.fav-btn)').click();
  await page.locator('.overlay .seg-btn', { hasText: 'Weiß' }).click();
  await page.locator('.overlay .primary', { hasText: 'Hinzufügen' }).click();
  await page.locator('.panel[data-player="p1"] .chip[data-key="life"]').click();
  const bg = (sel) => page.locator(sel).evaluate((e) => getComputedStyle(e).backgroundImage + ' ' + getComputedStyle(e).backgroundColor);
  const chips = '.panel[data-player="p1"] .chip';
  assert.match(await bg(`${chips}[data-key="poison"]`), /rgb\(39, 121, 59\)/, 'poison green');
  const tokenChips = page.locator(`${chips}[data-key^="tok"]`);
  const looks = await tokenChips.evaluateAll((els) => els.map((e) => [e.innerText, getComputedStyle(e).backgroundImage + ' ' + getComputedStyle(e).backgroundColor]));
  const find = (re) => looks.find(([txt]) => re.test(txt))?.[1] ?? '';
  assert.match(find(/Gobli/), /rgb\(210, 58, 42\)/, 'goblin red');
  assert.ok(looks.some(([, b]) => /gradient/.test(b) && /243, 236, 210/.test(b) && /26, 26, 26/.test(b)), 'white/black split: ' + JSON.stringify(looks));
  assert.ok(looks.some(([, b]) => /rgb\(26, 26, 26\)/.test(b) && !/gradient/.test(b)), 'black vampire');
  ok('Farben: Gift grün, Goblin rot, Vampir schwarz, weiß/schwarzer Spielstein geteilt; Feld bleibt Spielerfarbe');
  await shot('13-spielsteine-im-feld');

  // game end -> both tokens are remembered and move to the front; preset Goblin still there unchanged
  await longPressName('p1');
  await page.getByRole('button', { name: /Sieg erklären/ }).click();
  const remembered = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mtglc:tokens:v1')).entries).map((e) => e.uses));
  assert.deepEqual(remembered, [1, 1, 1]);
  await page.locator('.game-over').getByRole('button', { name: /Schließen/ }).click();
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  const top = await page.locator('.overlay .token-row').allInnerTexts();
  const freq = top.slice(4, 7);
  assert.ok(freq.some((x) => /Goblin\s+1\/1 · Rot · Eile/.test(x)) && freq.some((x) => /Vampir/.test(x)), top.join(' | '));
  assert.match(await page.locator('.overlay .card', { hasText: 'Alle bekannten' }).innerText(), /77 Spielsteine/);
  await page.locator('.overlay .card', { hasText: 'Alle bekannten' }).click();
  assert.equal(await page.locator('.overlay').last().locator('.token-row').count(), 77);
  await page.locator('.overlay').last().locator('.token-search').fill('hobbit');
  assert.equal(await page.locator('.overlay').last().locator('.token-row').count(), 11, 'search in the library (The Hobbit set tag)');
  await page.locator('.overlay').last().locator('.back-btn').click();
  ok('Spielende: genutzte Spielsteine gespeichert, stehen vorne; Liste wächst (75 → 77), Vorlagen bleiben');
  await page.locator('.overlay').last().locator('.close-btn').click();

  // layouts via setup
  for (const [n, life] of [
    [3, 40],
    [4, 40],
    [5, 30],
    [6, 40],
    [1, 20],
  ]) {
    await page.locator('.hub').click();
    await page.getByRole('button', { name: /Neues Spiel/ }).click();
    await page.locator('.overlay .seg').nth(0).getByRole('button', { name: String(n), exact: true }).click();
    await page.locator('.overlay .seg').nth(1).getByRole('button', { name: String(life), exact: true }).click();
    await page.getByRole('button', { name: /Spiel starten/ }).click();
    assert.equal(await page.locator('.panel').count(), n);
    for (let i = 1; i <= n; i++) assert.equal(await value(`p${i}`), String(life));
    // every panel's zones must be hittable (not covered)
    for (let i = 1; i <= n; i++) await zone(`p${i}`, 'plus').click({ trial: true });
    ok(`Layout ${n} Spieler mit ${life} Leben`);
    await shot(`05-layout-${n}`);
  }

  // custom start life
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Neues Spiel/ }).click();
  await page.locator('.overlay input.num').fill('25');
  await page.getByRole('button', { name: /Spiel starten/ }).click();
  assert.equal(await value('p1'), '25');
  ok('Freies Startleben 25');

  // ---- orientation ----
  const rots = () => page.locator('.panel').evaluateAll((els) => els.map((e) => [...e.classList].find((c) => /^rot\d+$/.test(c))));
  await page.locator('.hub').click();
  await page.locator('.overlay .card', { hasText: 'Neues Spiel' }).click();
  await page.locator('.overlay .seg').nth(0).getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: /Spiel starten/ }).click();
  assert.deepEqual([...new Set(await rots())].sort(), ['rot270', 'rot90'], 'portrait: 4 players at the sides');
  // ---- tiles: hold, drag onto another tile to swap, drag into the bin to delete (rotated seat) ----
  {
    const P = '.panel[data-player="p1"]';
    // regression: no hold-repeat may keep running after panels were rebuilt
    const lives = () => page.evaluate(() => JSON.parse(localStorage.getItem('mtglc:game:v1')).players.map((p) => p.life).join(','));
    const livesBefore = await lives();
    await page.waitForTimeout(1200);
    assert.equal(await lives(), livesBefore, 'no life changes without input');
    for (const name of ['Gift', 'Energie']) {
      await page.locator(`${P} .chip-add`).click();
      await page.locator('.overlay .tab', { hasText: 'Zähler' }).click();
      await page.locator('.overlay .card', { hasText: name }).first().click();
      await page.locator('.overlay').last().locator('.close-btn').click();
    }
    const order = () => page.locator(`${P} .chip[data-key]`).evaluateAll((els) => els.map((e) => e.dataset.key));
    assert.deepEqual(await order(), ['poison', 'energy']);
    const center = async (sel) => {
      const b = await page.locator(sel).boundingBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const drag = async (fromSel, toSel) => {
      const [x0, y0] = await center(fromSel);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      await page.waitForTimeout(550);
      assert.ok(await page.locator(`${P}.tile-dragging`).count(), 'hold lifts the tile');
      assert.equal(await page.locator('.hub.is-trash').evaluate((e) => e.style.getPropertyValue('--hub-rot')), '90deg', 'menu button became the bin, turned to p1');
      const [x1, y1] = await center(toSel);
      await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
      await page.mouse.move(x1, y1, { steps: 4 });
      await page.mouse.up();
    };
    await drag(`${P} .chip[data-key="energy"]`, `${P} .chip[data-key="poison"]`);
    assert.deepEqual(await order(), ['energy', 'poison'], 'tiles swapped');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mtglc:game:v1')).players[0].counters.map((c) => c.typeId));
    assert.deepEqual(saved, ['energy', 'poison'], 'order saved');
    assert.equal(await page.locator('.tile-ghost').count(), 0);
    // a short tap still selects the tile
    await page.locator(`${P} .chip[data-key="poison"]`).click();
    assert.match(await page.locator(`${P} .value-label`).innerText(), /Gift/);
    await page.locator(`${P} .chip[data-key="life"]`).click();
    // into the bin: counter removed, undo brings it back
    await drag(`${P} .chip[data-key="energy"]`, '.hub');
    assert.deepEqual(await order(), ['poison'], 'dropped into the bin: removed');
    assert.equal(await page.locator('.hub.is-trash').count(), 0, 'menu button back');
    assert.equal(await page.locator('.hub svg[data-icon="menu"]').count(), 1);
    assert.equal(await page.locator('.overlay').count(), 0, 'drop on the bin does not open the menu');
    await page.locator('.hub').click();
    const undoTile = page.locator('.overlay button:has(svg[data-icon="undo"])').first();
    await undoTile.waitFor();
    await undoTile.click();
    if (await page.locator('.overlay').count()) await page.locator('.overlay').last().locator('.close-btn').click();
    assert.deepEqual((await order()).sort(), ['energy', 'poison'], 'undo restores the deleted counter');
    ok('Kacheln: Halten zeigt Mülltonne, Ziehen auf andere Kachel tauscht (gespeichert), Mülltonne löscht, Rückgängig stellt her, Tippen wählt weiter');
  }

  // ---- holding the phone: open windows turn to the person holding it ----
  {
    await page.locator('.panel[data-player="p1"] .name').click();
    const sheetRotNow = () => page.locator('.overlay .sheet').last().evaluate((e) => [...e.classList].find((c) => /^rot\d+$/.test(c)));
    const tilt = (beta, gamma) => page.evaluate(([b, g]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: g })), [beta, gamma]);
    assert.equal(await sheetRotNow(), 'rot90', 'seat rotation while flat');
    await tilt(80, 0);
    assert.equal(await sheetRotNow(), 'rot0', 'held upright: faces the bottom edge');
    await tilt(0, 75);
    assert.equal(await sheetRotNow(), 'rot270', 'right edge down');
    await tilt(3, -4);
    assert.equal(await sheetRotNow(), 'rot90', 'flat again: back to the seat');
    await page.locator('.overlay').last().locator('.close-btn').click();
    ok('Handy gehalten: Fenster drehen sich zur haltenden Person, flach liegend zurück zur Sitzrichtung');
  }

  // device turned to landscape, automatic: players at the long sides
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  assert.deepEqual([...new Set(await rots())].sort(), ['rot0', 'rot180'], 'landscape auto: long sides');
  assert.equal(await page.locator('#app.turned').count(), 0);
  await shot('15-quer-4-spieler');
  ok('Querformat automatisch: Spieler an den Längsseiten');
  // fix portrait in the menu while the device is landscape: view turns by 90°
  await page.locator('.hub').click();
  await page.locator('.overlay .orient-card .seg-btn', { hasText: 'Hochformat' }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await page.locator('#app.turned').count(), 1);
  assert.deepEqual([...new Set(await rots())].sort(), ['rot270', 'rot90'], 'fixed portrait on landscape device');
  // tapping still works in the turned view
  const lifeBefore = await value('p1');
  await zone('p1', 'plus').click();
  assert.equal(Number(await value('p1')), Number(lifeBefore) + 1);
  await shot('16-hochformat-fest-auf-quer');
  ok('Hochformat im Menü festgelegt: Ansicht dreht sich, Tippen funktioniert');
  // fixed landscape on a portrait device
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await page.locator('.hub').click();
  await page.locator('.overlay .orient-card .seg-btn', { hasText: 'Querformat' }).click();
  assert.equal(await page.locator('#app.turned').count(), 1);
  assert.deepEqual([...new Set(await rots())].sort(), ['rot0', 'rot180']);
  await shot('17-querformat-fest-mit-menue');
  await page.locator('.overlay .orient-card .seg-btn', { hasText: 'Automatisch' }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  assert.equal(await page.locator('#app.turned').count(), 0);
  // the choice survives a reload
  await page.locator('.hub').click();
  await page.locator('.overlay .orient-card .seg-btn', { hasText: 'Querformat' }).click();
  await page.reload();
  await page.waitForSelector('.panel');
  assert.equal(await page.locator('#app.turned').count(), 1);
  await page.locator('.hub').click();
  await page.locator('.overlay .orient-card .seg-btn', { hasText: 'Automatisch' }).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  ok('Querformat im Menü festgelegt, Rückkehr zu Automatisch, Einstellung bleibt nach Neuladen');

  // app icon: last item in the settings, switches favicon/apple icon/manifest, survives reload
  await page.locator('.hub').click();
  const iconCard = page.locator('.overlay .appicon-card');
  assert.ok(await iconCard.isVisible());
  assert.ok(await iconCard.evaluate((e) => e.previousElementSibling.classList.contains('view-card')), 'below orientation and view, at the end');
  assert.ok(await iconCard.locator('.appicon-opt[data-icon="default"]').evaluate((e) => e.classList.contains('on')), 'default icon preselected');
  const links = () => page.evaluate(() => ({
    fav: document.querySelector('link[rel="icon"]').getAttribute('href'),
    apple: document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'),
    manifest: document.querySelector('link[rel="manifest"]').getAttribute('href'),
  }));
  await iconCard.locator('.appicon-opt[data-icon="classic"]').click();
  let l = await links();
  assert.match(l.fav, /icons\/classic\/favicon-32\.png$/);
  assert.match(l.apple, /icons\/classic\/apple-touch-icon\.png$/);
  assert.match(l.manifest, /manifest-classic\.webmanifest$/);
  const mf = await (await page.request.get(new URL(l.manifest, page.url()).href)).json();
  for (const ic of mf.icons) assert.equal((await page.request.get(new URL(ic.src, new URL(l.manifest, page.url())).href)).status(), 200, ic.src);
  await page.reload();
  await page.waitForSelector('.panel');
  l = await links();
  assert.match(l.manifest, /manifest-classic\.webmanifest$/, 'choice survives reload');
  await page.locator('.hub').click();
  await page.locator('.overlay .appicon-opt[data-icon="default"]').click();
  l = await links();
  assert.match(l.fav, /^\.\/favicon-32\.png$/);
  assert.match(l.manifest, /^\.\/manifest\.webmanifest$/);
  await page.locator('.overlay').last().locator('.close-btn').click();
  ok('App-Icon: Auswahl in den Einstellungen (ganz unten), Klassisch setzt Favicon/Apple-Icon/Manifest, bleibt nach Neuladen, zurück auf Standard');

  // language
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /English/ }).click();
  await page.locator('.hub').click();
  assert.ok(await page.getByRole('button', { name: /New game/ }).isVisible());
  await page.locator('.overlay').last().locator('.close-btn').click();
  ok('Sprache: Umschalten auf Englisch');

  // landscape sanity
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await shot('06-quer');
  assert.equal(await page.locator('.panel.big').count(), 0, 'phone keeps the compact layout');
  await page.locator('.hub').click();
  await page.locator('.overlay .view-card .seg-btn').nth(2).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.panel.big').count(), await page.locator('.panel').count(), 'large view can be chosen on a phone');
  await shot('19-handy-gross');
  await page.locator('.hub').click();
  await page.locator('.overlay .view-card .seg-btn').nth(0).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  await page.waitForTimeout(200);

  // tablet: life and the chosen counter as two big tiles, + upper half, − lower half of each.
  // "Automatisch" follows the screen: tablet-sized screen → large view
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.waitForTimeout(300);
  {
    const n = await page.locator('.panel').count();
    assert.equal(await page.locator('.panel.big').count(), n, 'tablet: every seat uses the big layout');
    const P = '.panel.big >> nth=0';
    const lifeBox = page.locator(P).locator('.big-box[data-key="life"]');
    const before = Number(await lifeBox.locator('.value').innerText());
    await lifeBox.locator('.zone-plus').click();
    await lifeBox.locator('.zone-plus').click();
    await lifeBox.locator('.zone-minus').click();
    await page.waitForTimeout(100);
    assert.equal(Number(await lifeBox.locator('.value').innerText()), before + 1, 'life tile: + upper, − lower');
    assert.equal(await page.locator(P).locator('.chip[data-key="life"]').count(), 0, 'no life tile in the row');
    // life stays on the left half, the right half is reserved even without a counter
    const boxes = page.locator('.panel.big').filter({ hasNot: page.locator('.big-box[data-key]:not([data-key="life"])') }).first();
    assert.equal(await boxes.locator('.big-empty').count(), 1, 'reserved counter area without a counter');
    const [lb, eb] = [await boxes.locator('.big-box[data-key="life"]').boundingBox(), await boxes.locator('.big-empty').boundingBox()];
    assert.ok(Math.abs(lb.width - eb.width) < 2, 'life tile keeps half the width');
  }
  await shot('20-tablet');
  // back to compact, then automatic; the choice survives a reload
  await page.locator('.hub').click();
  await page.locator('.overlay .view-card .seg-btn').nth(1).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.panel.big').count(), 0, 'compact view chosen');
  await page.reload();
  await page.waitForSelector('.panel');
  assert.equal(await page.locator('.panel.big').count(), 0, 'compact view kept after reload');
  await page.locator('.hub').click();
  await page.locator('.overlay .view-card .seg-btn').nth(0).click();
  await page.locator('.overlay').last().locator('.close-btn').click();
  ok('Tablet: Automatisch wählt Groß, Leben links und reserviertem Zählerbereich, +/− oben und unten; Umschalten auf Kompakt bleibt nach Neuladen');

  assert.deepEqual(errors, [], 'no console errors');
  ok('Keine Konsolenfehler');
  console.log(steps.map((s) => `✔ ${s}`).join('\n'));
  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
