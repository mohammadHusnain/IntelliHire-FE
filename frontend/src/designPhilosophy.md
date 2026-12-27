# How IntelliHire looks

The rules every screen follows. The values live in the code; this page says which file holds them and how to use them.

| Part of the product | Styles | Plan with the reasons |
|---|---|---|
| Candidate, Company and Admin portals | `src/styles/portal.css` | `docs/design/PORTALS_PLAN.md` |
| Landing page | `src/components/landing/landing.css` | `docs/design/LANDING_PLAN.md` |
| Sign-in and registration | `src/components/auth/auth.css` | `docs/design/AUTH_PLAN.md` |
| Typeface, everywhere | `src/styles/fonts.css` | |
| Shared classes (`btn-primary`, `field`, `surface`, `tag`) | `src/index.css` | |

The portals switch on through one attribute, `<html data-area="candidate | company | admin">` (`components/app/shell/PortalArea.jsx`). Public pages never carry it, so a change in `portal.css` cannot reach them.

## Rules for the portals

**Text.** DM Sans only. Sizes 12, 13, 14, 16, 20, 28, and 40 for a main score. Weights 400, 500 and 600. Sentence case, no words in capitals. Numbers that line up use `tabular-nums`.

**Colour.** Neutral greys and one orange, `#FF5A1F`.

| Use | Value |
|---|---|
| Main button, small marks | `#FF5A1F` with black text on it, never white |
| Orange words, links | `#B93A12` |
| Text | `#0D0D0D`, then `#57534E`, then `#78716C` |
| Thin lines | `#E7E5E4` |
| States | the tones of `Badge`: neutral, brand, success, warning, danger. Always with a word, never colour alone |

**Shape.** Buttons and fields 8, cards 12, dialogs 16. Spacing in steps of 4: 12 between items, 20 inside a card, 32 between sections. Shadows only on what floats: menus, dialogs, drawers.

**Buttons.** One orange button per screen: the thing most people came to do. Next to it at most one plain button. The rest goes into "More" (`ActionMenu`). On a phone every control is at least 44 high.

**Movement.** Content is simply there. Only menus, dialogs and drawers move, for under 0.2 seconds, and not at all when the person asked for less motion.

**Words.** Say what happens: "Close the role", not "Proceed". No middle dots or long dashes between facts. A failed page says what went wrong and offers "Try again".

## What makes each portal its own

| | Candidate | Company | Admin |
|---|---|---|---|
| Feels like | a coach | a hiring desk | a control room |
| The page answers | What should I do next? | Who needs a decision? | What waits, what is broken? |
| Sidebar | warm paper | white | black |
| Widest page | 1040 | 1440 | 1440 |
| Table row | 56 | 48 | 44 |
| Own detail | score ruler, black score tile | stage strip | waiting list, status line |

## Pieces to build with

Import them from `@/components/app/primitives`. Look here before drawing something new.

| Need | Piece |
|---|---|
| Top of a page | `PageHeader` |
| A few numbers | `StatStrip` |
| A list to work through | `DataTable`, or `RowList` when a row is more than cells |
| Search and filters | `FilterBar`, `Tabs`, `Pager` |
| Loading, empty, failed, not allowed | `PageState` |
| Details of one row | `Drawer` |
| A question before something final | `ActionDialog` |
| A form | `FormSection`, `FormField`, `Select`, `Choice` |
| A page with facts at the side | `SideLayout`, `FactList` |
| A score, or scores over time | `ScoreRuler`, `ScoreRow`, `ScoreTile`, `TrendChart` |
| Hiring stages | `StageStrip` |
| Settings | `SettingsLayout`, `SettingList`, `SettingRow` |

## Before a screen is done

1. Open it at 390, 820, 1100 and 1440 wide: nothing cut, nothing scrolling sideways.
2. Use it with the keyboard only: every control reachable, the focus visible, Escape closes what opened.
3. See it loading, empty, failed and without permission.
4. Text reaches a contrast of 4.5 to 1.
