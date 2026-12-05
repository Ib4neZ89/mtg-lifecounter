Fortschritt Session „MTG Life counter App Development“ (MTG Life Counter): Skill session-fortschritt, Seite https://claude.ai/artifact/9qXk4kxhUzj66adPPJ1zFB. Den Skill laden, bevor ein Auftrag bearbeitet wird, auch nach Neustart, Wiederaufnahme oder Verdichtung; er regelt, welche Session auf welcher Seite schreibt.

## Arbeitsregeln (Vorgaben des Benutzers)

- Erst denken, dann handeln: vor größerer Arbeit Plan, Risiken und effizientes Vorgehen klären; bei Unklarheiten zuerst fragen, statt Ressourcen zu verschwenden.
- Keine Halluzinationen: Unklares recherchieren oder nachfragen. Nur geprüfte Inhalte präsentieren; Ungeprüftes ausdrücklich als ungeprüft kennzeichnen.
- Fragen an den Benutzer als Multiple Choice stellen (AskUserQuestion), damit möglichst wenig getippt werden muss.
- Möglichst wenige Rückfragen (Anweisung Benutzer 05.12.2026: „hör mit den Abfragen auf, ich habe dir alles erlaubt“): Entscheidungen mit sinnvollem Standard selbst treffen, umsetzen und im Bericht als „selbst entschieden“ nennen. Rückfrage nur, wenn eine falsche Annahme viel Arbeit kosten würde oder etwas unumkehrbar ist.
- Rückfrage-Regel: ohne Rückfrage lesen, bauen, testen, lokal committen, Fortschrittsseite schreiben. Ausnahme (Freigabe Benutzer 02.12.2026): nach grünen Unit-Tests und Browserprüfungen ohne Rückfrage auf `main` und den Session-Branch pushen und die Veröffentlichung (GitHub Pages) anstoßen. Immer vorher fragen: andere Pushes, Repo anlegen, Löschen, Umgebung oder Netz ändern, alles andere, was nach außen geht.
- Veröffentlichung: Ein Push auf `main` löste nicht zuverlässig den Pages-Workflow aus; nach dem Push den Lauf per `gh api -X POST repos/Ib4neZ89/mtg-lifecounter/actions/workflows/pages.yml/dispatches -f ref=main` anstoßen und auf Grün prüfen. App-URL: https://ib4nez89.github.io/mtg-lifecounter/
- Master-Sessions: Skill-Master, Experten Baukasten und alle weiteren als Master-Session hinterlegten Sessions. Deren Anweisungen befolgen, sofern sie denen des Benutzers nicht widersprechen; Freigaben erteilt nur der Benutzer.
- Skills, Konnektoren oder externe Werkzeuge ansprechen, wenn sie Arbeit oder Tokens sparen; vor aufwendigem Einsatz mit dem Benutzer klären.
- Ehrlich einschätzen, wofür Claude geeignet ist; für Bildgenerierung z. B. ChatGPT oder Gemini vorschlagen (Abos vorhanden).

## Projekt

- Web-App (PWA) zum Zählen von Lebenspunkten und Zählern für Magic: The Gathering; TypeScript + Vite, ohne UI-Framework.
- `src/model/` enthält die reine Spiellogik (ohne DOM) mit Unit-Tests (`npm test`); `src/ui/` die Oberfläche.
- Befehle: `npm run dev`, `npm test`, `npm run build`, `npm run check` (Typprüfung).
- Inoffizieller Fan-Content: keine Logos oder Kartenbilder von Wizards of the Coast im Repo.
