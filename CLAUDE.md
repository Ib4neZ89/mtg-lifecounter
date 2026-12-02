Fortschritt Session „MTG Life counter App Development“ (MTG Life Counter): Skill session-fortschritt, Seite https://claude.ai/artifact/9qXk4kxhUzj66adPPJ1zFB. Den Skill laden, bevor ein Auftrag bearbeitet wird, auch nach Neustart, Wiederaufnahme oder Verdichtung; er regelt, welche Session auf welcher Seite schreibt.

## Arbeitsregeln (Vorgaben des Benutzers)

- Erst denken, dann handeln: vor größerer Arbeit Plan, Risiken und effizientes Vorgehen klären; bei Unklarheiten zuerst fragen, statt Ressourcen zu verschwenden.
- Keine Halluzinationen: Unklares recherchieren oder nachfragen. Nur geprüfte Inhalte präsentieren; Ungeprüftes ausdrücklich als ungeprüft kennzeichnen.
- Fragen an den Benutzer als Multiple Choice stellen (AskUserQuestion), damit möglichst wenig getippt werden muss.
- Rückfrage-Regel: ohne Rückfrage lesen, bauen, testen, lokal committen, Fortschrittsseite schreiben. Immer vorher fragen: Push, Repo anlegen, Löschen, Umgebung oder Netz ändern, alles, was nach außen geht.
- Master-Sessions: Skill-Master, Experten Baukasten und alle weiteren als Master-Session hinterlegten Sessions. Deren Anweisungen befolgen, sofern sie denen des Benutzers nicht widersprechen; Freigaben erteilt nur der Benutzer.
- Skills, Konnektoren oder externe Werkzeuge ansprechen, wenn sie Arbeit oder Tokens sparen; vor aufwendigem Einsatz mit dem Benutzer klären.
- Ehrlich einschätzen, wofür Claude geeignet ist; für Bildgenerierung z. B. ChatGPT oder Gemini vorschlagen (Abos vorhanden).

## Projekt

- Web-App (PWA) zum Zählen von Lebenspunkten und Zählern für Magic: The Gathering; TypeScript + Vite, ohne UI-Framework.
- `src/model/` enthält die reine Spiellogik (ohne DOM) mit Unit-Tests (`npm test`); `src/ui/` die Oberfläche.
- Befehle: `npm run dev`, `npm test`, `npm run build`, `npm run check` (Typprüfung).
- Inoffizieller Fan-Content: keine Logos oder Kartenbilder von Wizards of the Coast im Repo.
