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
  await page.locator('.overlay .icon-btn').click();
  ok('Undo: 3 Schritte in umgekehrter Reihenfolge, Halten und Tipps je als ein Schritt');
  await zone('p2', 'minus').click();
  assert.equal(await value('p2'), '19');

  // counters: add poison to p1, select it, reach 10 -> defeated
  await page.locator('.panel[data-player="p1"] .chip-add').click();
  await page.locator('.overlay .tile', { hasText: 'Gift' }).click();
  await page.locator('.overlay .icon-btn').click();
  await page.locator('.panel[data-player="p1"] .chip[data-key="poison"]').click();
  assert.match(await page.locator('.panel[data-player="p1"] .value-label').innerText(), /Gift/);
  for (let i = 0; i < 10; i++) await zone('p1', 'plus').click();
  assert.equal(await value('p1'), '10');
  assert.ok(await page.locator('.panel[data-player="p1"]').evaluate((e) => e.classList.contains('is-defeated')));
  ok('Zähler: Gift hinzugefügt, als Hauptwert gewählt, bei 10 „besiegt“');
  await shot('02-gift-besiegt');
  await page.locator('.panel[data-player="p1"] .chip[data-key="life"]').click();
  assert.equal(await value('p1'), '20');

  // custom counter
  await page.locator('.panel[data-player="p2"] .chip-add').click();
  await page.locator('.overlay summary').click();
  await page.locator('.overlay .field input').nth(0).fill('Rad');
  await page.locator('.overlay .field input').nth(1).fill('R');
  await page.locator('.overlay .field input').nth(2).fill('2');
  await page.getByRole('button', { name: /Anlegen/ }).click();
  await page.locator('.overlay .primary', { hasText: 'Schließen' }).click();
  assert.equal(await page.locator('.panel[data-player="p2"] .chip[data-key="custom1"] .chip-val').innerText(), '2');
  ok('Eigener Zähler: angelegt mit Startwert 2');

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
  await page.locator('.overlay .icon-btn').click();

  // history lists entries
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Verlauf/ }).click();
  const items = await page.locator('.history li').count();
  assert.ok(items >= 5, `history items ${items}`);
  ok(`Verlauf: ${items} Einträge`);
  await shot('04-verlauf');
  await page.locator('.overlay .icon-btn').click();

  // persistence
  const before = [await value('p1'), await value('p2')];
  await page.reload();
  await page.waitForSelector('.panel');
  assert.deepEqual([await value('p1'), await value('p2')], before);
  ok('Speichern: Stand übersteht Neuladen');

  // add a player during the game: others keep their values
  const keep = [await value('p1'), await value('p2')];
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Spieler hinzufügen/ }).click();
  assert.equal(await page.locator('.panel').count(), 3);
  assert.deepEqual([await value('p1'), await value('p2')], keep);
  assert.equal(await value('p3'), '20');
  assert.equal(await page.locator('.panel[data-player="p3"] .name').innerText(), 'Spieler 3');
  ok('Spieler hinzufügen mitten im Spiel: andere behalten ihren Stand, neuer mit Startleben');
  await shot('07-spieler-hinzugefuegt');

  // remove a player and undo it
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Spieler entfernen/ }).click();
  await page.locator('.overlay .tile', { hasText: 'Spieler 2' }).click();
  assert.equal(await page.locator('.panel').count(), 2);
  assert.equal(await page.locator('.panel[data-player="p2"]').count(), 0);
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /Rückgängig/ }).click();
  await page.locator('.overlay .icon-btn').click();
  assert.equal(await page.locator('.panel').count(), 3);
  assert.equal(await value('p2'), keep[1]);
  ok('Spieler entfernen und per Rückgängig mit allen Werten zurückholen');

  // name pill: short tap = rename sheet
  await page.locator('.panel[data-player="p1"] .name').click();
  assert.ok(await page.locator('.overlay h2', { hasText: 'Spieler bearbeiten' }).isVisible());
  await page.locator('.overlay .icon-btn').click();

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
  await page.locator('.overlay .icon-btn').click();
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

  // language
  await page.locator('.hub').click();
  await page.getByRole('button', { name: /English/ }).click();
  await page.locator('.hub').click();
  assert.ok(await page.getByRole('button', { name: /New game/ }).isVisible());
  await page.locator('.overlay .icon-btn').click();
  ok('Sprache: Umschalten auf Englisch');

  // landscape sanity
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await shot('06-quer');

  assert.deepEqual(errors, [], 'no console errors');
  ok('Keine Konsolenfehler');
  console.log(steps.map((s) => `✔ ${s}`).join('\n'));
  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
