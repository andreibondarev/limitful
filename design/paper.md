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

**Rows**, top to bottom. Phone screens start every 470 across, from x -195.

| y | Artboards |
|---|---|
| -422 | 01 to 05 |
| 502 | 06 to 10 |
| 1426 | 11 to 15. 14 is taller and ends at 2546 |
| 2350 | 16 and 17, a gap under 14, then 18 to 22 from x 2155 |
| 3354 | W1, W2, W3 |
| 4294 | W5, W4, W6, W7, in that order |
| 5314 | 23 to 28 |

More phone screens go on after 28, and then in new rows below it.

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

- Phone screens: `b6d7a2f`, on January 1, 2027. Nothing is waiting to go in.
- Web screens: `10dd83e`

**In the app but not drawn yet:** setup has three steps now, with new words on
03 and a new step for turning speech into text (`Welcome.tsx`, `Keys.tsx`), the
Lifelog can open with a summary of the day (`Told` in `Lifelog.tsx`), and the
last line on 11 depends on who answers questions.
