# MTG Life Counter

Web-App (PWA) zum Zählen von Lebenspunkten und Zählern für Magic: The Gathering. Läuft im Browser auf Android, iPhone/iPad und PC, offline nutzbar und auf dem Home-Bildschirm installierbar.

## Funktionen (Version 1)

- 1–6 Spieler, Felder zum Tisch ausgerichtet; Startleben 20 / 30 / 40 oder frei; Spieler auch während des Spiels hinzufügen oder entfernen; Namensschild gedrückt halten = Verschieben (andere rücken nach) oder Löschen; alles rückgängig machbar
- Leben: obere Hälfte tippen = +1, untere = −1, Halten zählt weiter; laufende Änderung wird angezeigt
- Verlauf mit Uhrzeit; Rückgängig über mehrere Schritte (schnelle Änderungen an einem Wert zählen als ein Schritt)
- Zähler je Spieler: Gift (besiegt bei 10), Energie, Erfahrung, Loyalität, Sturm, Schätze, Spielsteine, +1/+1-Marken, Mana W/U/B/R/G/C und eigene Zähler; Zähler erscheinen als Hochformat-Kacheln neben dem großen Wert (Wert mit +/− nimmt höchstens die halbe Kachel ein); Kachel antippen macht den Zähler zum großen Wert
- Ausscheiden: automatisch bei 0 Leben oder 10 Gift (Regel 704.5a/c), außer „🛡 Schutz“ ist eingeschaltet (z. B. „Du kannst das Spiel nicht verlieren“); Rückgängig-Knopf im Feld für 3 Minuten bzw. bis zur nächsten Zähleränderung; Aufgeben, Sieg erklären und Zurückholen über das Namensschild bzw. ☰
- Statistik (☰ → Statistik): Siege, Niederlagen, Unentschieden, Siegquote, Platzierungen, Ø Platz, wer wen besiegt hat, letzte Spiele mit Dauer; filterbar nach Spielerzahl; Spieler werden am Namen erkannt; gespeichert auf dem Gerät, Export/Import als JSON-Datei
- Spielsteine (über ＋ im Feld): Suchleiste (Name, Typ, Farbe, Fähigkeit, Werte), Favoriten per Stern (Standard: 1/1 grüner Elfenkrieger, 1/1 weißer Vampir mit Lebensverknüpfung, 1/1 weißer Remasuri, 1/1 roter Goblin), danach 4 Vorschläge nach Beliebtheit, alle 75 hinterlegten (u. a. Zombies, Elfen, Vampire und die Spielsteine der Edition „The Hobbit“, per Suchwort „Hobbit“ findbar); Planeswalker-Zähler (im Spielstein- und Zähler-Menü): Farbe, Start-Loyalität und optional Name wählen, jeder Planeswalker bekommt eine eigene Kachel, die die Loyalität zählt und gelernten aufklappbar und durchsuchbar; Editor für Kreaturen (Farben, Stärke/Widerstand, Fähigkeiten, Typ) und Artefakte (Schatz, Speise, Blut …); Vorschläge als Basis anpassbar; Namensvorschlag aus Typ, Werten und Fähigkeiten; genutzte Spielsteine (5 Minuten im Spiel oder beim Spielende vorhanden) werden gemerkt und rücken nach vorn
- Farben: Jeder Spieler hat seine Grundfarbe; Funktionen mit eigener Magic-Farbe haben Vorrang (Spielsteine in ihren Farben, mehrfarbig geteilt; Gift und +1/+1 grün; Sturm rot; Mana in Manafarbe; Artefakte und Farbloses grau; Ausscheiden/tödliche Werte schwarz); eigene Zähler mit wählbarer Farbe
- Hoch- und Querformat: folgt der Drehung des Geräts; im Menü (Einstellungen → Ausrichtung) auf Hoch- oder Querformat festlegbar, dann dreht die App ihre Ansicht selbst; im Querformat sitzen die Spieler an den Längsseiten
- Ansicht (Einstellungen → Ansicht): Automatisch (Tablet/großer Bildschirm → Groß, Smartphone → Kompakt), Kompakt oder Groß. Groß: Lebenspunkte immer als große Kachel links, rechts daneben der gewählte Zähler (z. B. Planeswalker); der Bereich bleibt reserviert und zeigt ohne Zähler „Zähler wählen“. Jede große Kachel hat + in der oberen und − in der unteren Hälfte, außen am Rand; weitere Kacheln in einer Reihe darunter.
- App-Icon wählbar (Einstellungen → App-Icon, ganz unten): Standard oder Klassisch; gilt für den Browser-Tab und beim nächsten „Zum Startbildschirm hinzufügen“ (eine Web-App kann ein vorhandenes Startbildschirm-Symbol nicht selbst ändern)
- Fenster drehen sich zur Person, die das Handy hält (Lagesensor); liegt das Handy flach, zeigen sie zum Platz des Spielers
- Kacheln sortieren: Kachel halten, dann auf eine andere ziehen (Plätze tauschen); beim Halten wird der Menüknopf in der Mitte zur Mülltonne (zum haltenden Spieler gedreht), hineinziehen löscht den Zähler (rückgängig machbar); über die Kacheln wischen blättert
- Bearbeiten: Ist ein Spielstein oder eigener Zähler der große Wert, öffnet der Stift daneben den Editor; Änderungen gelten an Ort und Stelle, Anzahl bzw. Wert bleiben
- Spielstein-Farben: Weiß, Blau, Schwarz, Rot, Grün, Farblos; Kreaturen zusätzlich als Artefakt (Artefaktkreatur)
- Würfel (W4–W20), Münze, zufälliger Startspieler
- Spielstand wird bei jeder Änderung gespeichert; Bildschirm bleibt an (sofern der Browser die Wake-Lock-API unterstützt)
- Deutsch und Englisch

## Gestaltung

Menüs und Fenster folgen den Design-Mockups (goldene Abschnittsüberschriften, Karten mit Untertitel, Reiter im Fenster „Zähler & Spielsteine“, Unterseiten „Spieler verwalten“ und „Bibliothek“). Icons: [Lucide](https://lucide.dev) (ISC-Lizenz), je Bedeutung genau ein Icon.

## Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Unit-Tests der Spiellogik
npm run build      # Typprüfung + Build nach dist/
npm run e2e        # Browserprüfung gegen laufende Vorschau (npx vite preview --port 4173)
```

Deployment: `.github/workflows/pages.yml` veröffentlicht `main` auf GitHub Pages (Pages-Quelle „GitHub Actions“).

Inoffizieller Fan-Content gemäß der Fan-Content-Richtlinie von Wizards of the Coast; nicht von Wizards genehmigt oder unterstützt.
