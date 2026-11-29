# Data Viz: how a chart is formed and rendered

The Data Viz page (`frontend/features/dataviz/`) charts the messages of one topic. The user drags fields onto
shelves, Rust reads and aggregates the messages, and the frontend reshapes the aggregated rows into what Recharts
draws. Each step is a pure function with its own tests, and only the last one touches React.

```
 FieldCatalog ─chartFields─▶ ChartField[] ─dropField─▶ ChartSpec ─toRequest─▶ ChartRequest
 (sampled messages)          (field list)               (shelves)              │ chart_messages (Rust)
                                                                               ▼
       DataVizChart ◀─chartType── Plot ◀──────toPlot────────────────────── ChartData
       DataTable / CSV ◀─plotTable─┘                                        (aggregated rows)
```

| Stage | Module | Tests |
| --- | --- | --- |
| Fields offered | `fields.ts` | (via `messages` catalog) |
| Shelves → spec → request | `spec.ts` | `spec.test.ts` |
| Fetching | `api.ts`, `queries.ts` | |
| Rows → plot | `plot.ts` | `plot.test.ts` |
| Click → filter | `drill.ts` | `drill.test.ts` |
| Saved charts | `saved.ts`, `saved-store.ts` | `saved.test.ts` |
| Drawing | `components/dataviz-chart.tsx`, `components/data-table.tsx` | |

## 1. Fields

`useTopicFields` (from the `messages` feature) samples the newest messages of the topic and builds a
`FieldCatalog`. `chartFields` turns it into the field list, most common fields first, with a `FieldKind` for each:

- `number`: values are numbers. Dropped on Y, these are summed by default.
- `time`: the built-in `timestamp`, or strings that all look like dates (`2026-10-01`, `2026-10-01T08:00:00Z`).
  On X or Series these are bucketed (by day by default).
- `text`: everything else, including booleans and built-ins such as `partition`. They are grouped by value.

Objects and arrays aren't listed, but their leaf fields are. `offset` is skipped.

## 2. The spec

`ChartSpec` (`spec.ts`) is all the state a chart has. The drag-and-drop UI only ever edits it, through
`dropField`, `withXFields` and plain updates. The draft lives in a per-cluster Zustand store (`spec-store.ts`)
that keeps an undo history, so every change can be undone.

| Shelf | Spec field | Rules |
| --- | --- | --- |
| X axis | `x`, `xMore` | Up to `MAX_X_FIELDS` (3). Two or more fields make each group a combination. |
| Series | `series` | One field. It splits the first measure into one line, bar or stack per value. |
| Y axis | `measures` | Up to `MAX_MEASURES` (4). Dropping onto a full shelf replaces the last measure. |

`aggregatesFor` limits which aggregates a measure can use. Text fields can only use `count` and `distinct`.
Number fields can use any of them.

Other settings: `range` (latest N, since N hours, or the whole topic), `filter` (MQL), `chart` (`null` picks
the type automatically), `top`, `legend`, `sort` and `palette`. `legend`, `sort`, `palette` and `xMore` are
optional, so charts saved before those settings existed still load.

### Choosing the chart type

`chartType(spec)` picks the chart that gets drawn:

- With no x field, the chart is `"number"` (a row of stat cards). If there is a series but no x field, it's a bar chart.
- If the user picked a type, that type is used.
- Otherwise it's a `line` when the x axis is a single bucketed time field (`isTimeAxis`), and a `bar` in every
  other case.

`chartConflict` explains why a picked type can't show the spec. Pie and radial charts draw one slice per x
group, so they can't have a series or more than one x field. `missingPart` returns the empty-state message
while the spec has no topic or no measure.

### Building the request

`toRequest(spec, now)` turns the spec into the `ChartRequest` that Rust aggregates. It returns `null` while
`missingPart` says the spec is incomplete. It also works out the range: `since` becomes
`from: "timestamp"` with `now - hours`, and every range is capped at `MAX_MESSAGES` (500,000, mirroring
`MAX_CHART_MESSAGES` in Rust). Slots become plain `{ field, bucket }` dimensions, and the filter is trimmed,
with an empty filter sent as `null`.

## 3. Fetching

`useChartData` (`queries.ts`) calls `chart_messages` through `dataVizApi.chart`. Some details:

- The **query key is the spec, not the request**. `toRequest` runs inside `queryFn` with `Date.now()`, so
  "Last 24 hours" is measured from when the read starts rather than recomputed on every render.
- `enabled` is `toRequest(spec, 0) !== null`, so an incomplete chart never reaches Rust.
- `staleTime: Infinity`, because a scan is expensive. It reads again only when the spec changes or the user
  clicks refresh. `keepPreviousData` keeps the old chart on screen, under an overlay that shows a random loading phrase (`loading-phrases.ts`).

Rust (`crates/kui_desktop/src/features/messages/service.rs` and `crates/kui_dataviz`) reads in chunks of
500 messages and drops each message once it has been added. It stops at the limit or after 20 seconds.
The result (`ChartData`, mirrored in `types.ts`) is already limited and ordered:

- `rows`: one `ChartRow` per (x group, series group), with one value per measure (`null` when no message had a
  number for it). The rows are sorted by x and then by series.
- Categorical x groups beyond `top`, and series beyond 10, are merged into an `Other` key. A time axis keeps
  every period, in time order. Categories are sorted by the first measure, largest first, followed by
  `(none)` (`missing`) and then `Other`.
- `GroupKey` is `text`, `time` (period start in epoch ms), `missing`, `other`, or `combo` (one part per
  x field).
- `scanned`, `matched`, `missing[]`, `stop` and `approximate` feed the summary line under the chart
  (`ScanSummary`).

## 4. Rows to plot

`toPlot(data, spec)` in `plot.ts` turns the rows into a `Plot`:

```ts
interface Plot {
  points: PlotPoint[];          // one per x group: { label, s0: 12, s1: 4 } or { label, m0: 12, m1: 3.5 }
  series: PlotSeries[];         // one per drawn key: { key: "s0", label: "paid", color: "var(--chart-1)" }
  groups: (GroupKey | null)[];  // the x group behind each point, for drill-down
}
```

It runs three steps in order:

1. **`fillGaps`** (time axis only). It adds the periods no message fell in, so a line doesn't jump across a quiet
   day. A filled period is `0` for count, distinct and sum, and `null` for average, min, max and median. It gives
   up after 2,000 periods and leaves the gaps as they are.
2. **`sortRows`** (only when `spec.sort` is set). It reorders the x groups by value or label but keeps each
   group's rows together. The value is the group's total for count and sum, and its largest series value for
   other aggregates, because averages don't add up across series. `(none)` and `Other` stay last.
3. **Reshape**. The rows are reshaped one of two ways:
   - `byMeasure` (no series): each point gets one key per measure (`m0`, `m1`, …).
   - `bySeries` (with series): each point gets one key per series value (`s0`, `s1`, …), plotting the first
     measure only. Series are ordered largest first (time order for bucketed series), with `(none)` and
     `Other` last.

Labels come from `xLabel` / `groupLabel`. Text is shown as is, and empty text as `(empty)`. Time is shown in UTC
at the bucket's precision (`periodLabel`), `missing` as `(none)`, `other` as `Other`, and a combo as its parts
joined with ` · `.

`plotTable(plot, xHeader(spec))` turns the same plot into columns and rows, so the table view and the CSV export
show exactly what the chart draws.

## 5. Rendering

`DataVizPage` computes `plot` with `useMemo` from `chart.data` and `spec`. `ChartArea` then shows one of these:
the empty state, the conflict message, `DataTable` (capped at 500 rows), or `DataVizChart`.

`DataVizChart` switches on `chartType(spec)`:

| Type | View | What it draws |
| --- | --- | --- |
| `number` | `Numbers` | One `StatCard` per series from the single point |
| `bar`, `hbar`, `line`, `area` | `AxisView` | One `Bar` / `Line` / `Area` per `plot.series` against `label` |
| `radar` | `RadarView` | x groups as spokes, one polygon per series |
| `pie`, `radial` | `SliceView` | One slice per point of the first series, with empty and zero slices dropped |

Details:

- **Stacking.** With a series, bars and areas share `stackId="total"`, so a stack adds up to the group's total.
  Only the top segment gets rounded corners.
- **Axes.** Long category ticks are cut to 16 characters (the tooltip shows them in full). Value axes use compact
  number formatting. Line dots are drawn only up to 40 points, and lines use `connectNulls`.
- **Legend.** `legendFor` places it where the user chose. It is hidden when there is only one series, since the
  axis label already says what it is.
- **Drill-down.** A click reports the index of a point (`clickedPoint` reads Recharts' `activeTooltipIndex`,
  and slices carry their original `point` index). `drillFilter(spec, plot.groups[i])` turns that group into
  an MQL condition (`path = 'x'`, `path IS NULL`, or a `>= … AND < …` period range) and ANDs it onto the
  filter. `Other`, and keys Rust cut at 200 characters, can't be matched back to a condition, so clicking them
  does nothing.

### Colours

Colours go through CSS variables at three levels:

1. `seriesColor(i)` returns `var(--chart-N)`, cycling through 8 colours. `Other` and `(none)` always get
   `var(--muted-foreground)`, so they read as leftovers.
2. shadcn's `ChartContainer` (`components/ui/chart.tsx`) gets a `ChartConfig` keyed by series key and writes
   `--color-s0: var(--chart-1)` and so on. The marks then use `fill="var(--color-s0)"`.
3. `--chart-1…8` are defined for light and dark in `frontend/index.css`. A `data-palette="ocean"` (etc.)
   attribute on the chart card overrides them, which is how `spec.palette` takes effect. `PaletteSwatch`
   in the picker uses the same attribute.

Because the series keys are generated by us (`s0`, `m1`, `p3`), the CSS the chart writes never contains message
data. Labels from messages are rendered only as React/SVG text, so they are escaped. See "Treat message keys,
values and headers as untrusted" in [CODE_STANDARDS.md](CODE_STANDARDS.md#security).

## 6. Export and saving

- **PNG.** `exportAs` takes the rendered `svg.recharts-surface` from the card and rasterizes it with `svgToPng`
  on the card's computed background colour. `export_chart` then asks the user where to save it. This is only
  offered in the chart view, for a drawable, non-number chart.
- **CSV.** `toCsv` of `plotTable`, the same data the table view shows.
- **Saved charts.** These store the `ChartSpec` (not the data) in `settings.json` under `kui.charts`. On load,
  `isSavedChart` / `isChartSpec` check every entry, because the file may be old or edited by hand. Opening a
  saved chart resets the undo history to its spec.

## Adding a chart type

1. Add the variant to `ChartType` in `spec.ts` and to `CHARTS` in `saved.ts`, so saved charts using it pass
   validation.
2. If the new type shows one slice per group, add it to `isSliceChart` so `chartConflict` applies.
3. Add a case to the `switch` in `DataVizChart`. The switch is exhaustive, so `tsc` lists every place left to
   update. Draw from `plot.points` / `plot.series` and colour with `var(--color-<key>)`.
4. Add an entry, with an icon from `icons`, to `CHART_TYPES` in `dataviz-page.tsx`.

New reshaping rules belong in `plot.ts` with a case in `plot.test.ts`, not in the component.
