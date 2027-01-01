# Limitful in Paper

What the `ui-paper` skill in
[andreibondarev/skills](https://github.com/andreibondarev/skills) needs to
know about this project. Read it before drawing or syncing screens.

- **File:** "Limitful phone app",
  https://app.paper.design/file/01MB4163JAJC76Y05YTAGCHZPM
- **Plan:** free, with a daily limit on MCP calls
- **Direction:** the phone app comes first, and the web app is its companion.
  Where a design and the app differ, the app counts.

## Screens

| Source | Artboards | Size | Drawn from |
|---|---|---|---|
| `design/phone-first/` | 01 to 28 | 390 by 844, except 14 at 390 by 1120 | `mobile/src/*.tsx`, `mobile/src/words.ts` |
| `design/web-companion/` | W1 to W7 | 1280 by 860, except W7 at 390 by 844 | `src/limitful/web/index.html` |

Each artboard has the name in its fragment's outer `layer-name`, such as
"04 Lifelog". New phone screens take the next number, and numbers are not
reused.

**Rows:** five phone screens to a row for 01 to 15, with about 80 between
them. The fourth phone row holds 16, 17 and then 18 to 22. 23 to 28 go in a
fifth row, in number order. The web screens have their own rows below the
first phone ones, so read the layout before you place anything.

**Shared parts:** the tab bar is on 04, 09, 10, 15, 17 and 23 to 26. The
pendant dock is on those and, in every state, on 14. A change to either
touches all of them.

13 Lock screen is a proposal that the app does not have yet.

## Style

Colours, type sizes and components are in `mobile/src/brand.tsx` (`light`,
`dark`, `ui`, `Button`, `Card`, `Row`). Icons are Feather, and the yellow star
is `Star`. Text is Outfit. Titles and quotes are Charter, which Macs have; use
Charis SIL for previews elsewhere. The story is Wednesday, December 30 at 4:38,
and its people and conversations are made up.

## Synced

- Phone screens: `68fa8cb`. Waiting to go in: 04, 09, 10, 12, 15, 17 and 18
  redrawn, and 23 to 28 new, for the Ask tab and the theme setting.
- Web screens: `10dd83e`

**In the app but not drawn yet:** setup has three steps now, with new words on
03 and a new step for turning speech into text (`Welcome.tsx`, `Keys.tsx`), the
Lifelog can open with a summary of the day (`Told` in `Lifelog.tsx`), and the
last line on 11 depends on who answers questions.
