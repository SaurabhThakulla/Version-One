# Sharing Architecture

## Scope

Sharing a diet summary, a training summary, a completed workout, or a completed
run/ride out of the app through the platform share sheet. This is distinct from
`Share to Feed`, which publishes a workout to the in-app community feed (see
`posts.md`).

## Client Files

- `client-mobile/src/components/share/ShareSheet.tsx` (template + field picker)
- `client-mobile/src/components/share/ShareCard.tsx` (the card, drawn in SVG)
- `client-mobile/src/components/share/sharePayloads.ts` (app data -> payloads)
- `client-mobile/src/components/share/shareTemplates.ts`
- `client-mobile/src/components/share/shareTypes.ts`
- `client-mobile/src/services/share/shareService.ts` (rasterise, write, share)

## Entry Points

| Surface | File |
| --- | --- |
| Diet Detail card | `screens/HomeScreen/ProfileScreen.tsx` |
| Exercise Detail card | `screens/HomeScreen/ProfileScreen.tsx` |
| Workout Breakdown | `screens/workout/WorkoutBreakdownScreen.tsx` |
| Workout completion | `screens/workout/WorkoutCompleteScreen.tsx` |
| Activity completion | `screens/activity/ActivityCompleteScreen.tsx` |
| Activity detail | `screens/activity/ActivityDetailScreen.tsx` |

## Rules

- Tapping Share never shares. It opens the sheet, which shows the exact card
  that would leave the app.
- Nothing appears on a card unless its field is selected. Fields marked
  `sensitive` (calorie goal, start coordinates) always start unselected.
- A metric the app did not record is left out of the payload entirely rather
  than offered as a zero.
- The card is drawn in SVG so `Svg.toDataURL` can rasterise the same component
  at 1080px for export and at preview size on screen. There is no second layout
  to keep in sync.
- Export writes a PNG to the cache directory and hands it to `expo-sharing`.
  Every step falls back to sharing the text summary rather than failing the tap:
  no rasteriser, no share services, or a target that only accepts text.
- Cached exports are cleared on sign-out.

## Templates

Each template is a different layout and tone, not a colour swap:
`bold`, `minimal`, `grid`, `record`, `streak`, `route`. Sets are grouped per
share kind in `shareTemplates.ts`.
