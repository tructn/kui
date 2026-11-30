# The `kui_dataviz` crate

`crates/kui_dataviz` turns messages into **chart rows**. It groups messages by the x axis, aggregates one or more
measures in each group, and hands back a small, ordered table. It does not read Kafka, draw anything or know about
the app shell: the caller decides which messages to read and when to stop.

The other half of the feature, how the Data viz page builds a spec and draws the rows, is
[section 8](#8-the-frontend-from-fields-to-pixels).

| If you want to... | Read |
|---|---|
| Know what the crate does | [1. Purpose](#1-purpose) |
| Use it from Rust | [2. Public API](#2-public-api) |
| See how a message becomes a row | [3. How a chart is built](#3-how-a-chart-is-built) |
| Know the memory bounds | [4. Limits that protect the app](#4-limits-that-protect-the-app) |
| Find a file | [5. Module reference](#5-module-reference) |
| Change something | [7. How to change things](#7-how-to-change-things) |

---

## 1. Purpose

The crate answers: *for each value of these fields, what are the count, sum, average ... of those fields?* It is
the aggregation step of a "group by" over a topic, with **bounded memory**. Every message is added as it is read and
then dropped; only the groups are kept, and their number is capped, so a topic of unique ids cannot exhaust memory.

Fields use MQL paths (`value.total`, `lower(headers.source)`, `value.items[*].qty`) through
`kui_mql::Field`, so the chart and the filter bar read messages the same way.

## 2. Public API

```rust
use kui_dataviz::{Aggregate, Chart, ChartSpec, Dimension, Measure};

let spec = ChartSpec {
    x: vec![Dimension { field: "value.status".into(), bucket: None }],
    measures: vec![Measure { field: Some("value.total".into()), aggregate: Aggregate::Sum }],
    top: 10,
};
let mut chart = Chart::new(&spec)?;   // Err(SpecError) before anything is read
for message in messages {             // any `kui_mql::Record`
    chart.add(&message);
}
let rows = chart.rows();              // Vec<ChartRow>, ordered and ready to draw
```

| Type | Role |
|---|---|
| `ChartSpec { x, measures, top }` | What to draw. Deserialized from the UI request |
| `Dimension { field, bucket }` | An x field. With a `TimeBucket` (`Minute`, `Hour`, `Day`, `Week`, `Month`, in UTC, weeks start on Monday) it groups by period |
| `Measure { field, aggregate }` | What to compute. `field` is `None` only for `Count` of messages |
| `Aggregate` | `Count`, `Sum`, `Avg`, `Min`, `Max`, `Median`, `Distinct` |
| `Chart` | The accumulator: `new`, `add`, `rows`, plus `matched()`, `missing()` and `approximate()` |
| `ChartRow { x, values }` | One group: its key and one `Option<f64>` per measure (`None` when no message had a number) |
| `GroupKey` | `Text`, `Time`, `Missing`, `Other` or `Combo` (one part per x field) |
| `SpecError` | Why a spec cannot be drawn, worded for the user |

## 3. How a chart is built

```mermaid
flowchart LR
    SP[ChartSpec] -->|Chart::new<br/>validates| C[Chart]
    M[message] -->|add| X["x_keys<br/>group ids"]
    M -->|add| S["Samples<br/>per measure"]
    X --> G[(groups: HashMap)]
    S --> G
    G -->|rows| F["fold_rare<br/>(categories only)"]
    F --> O["order<br/>by first measure or time"]
    O --> R[Vec of ChartRow]
```

1. **`Chart::new`** checks the spec first (at least one measure, a field for every aggregate but `Count`, valid
   field paths) so a typo fails before any message is read.
2. **`add`** counts the message as matched, collects each measure's *samples* (numbers, or hashes for `Distinct`),
   and finds the message's x keys. A message with an array on the x axis (`[*]`) lands in several groups, one per
   distinct value. A message with nothing for a field lands in `Missing`. Several x fields give one `Combo` group
   per combination.
3. **`rows`** orders and trims:
   - Categories (text groups) are sorted largest first by the **first measure**; groups past `top` are merged into
     `Other`.
   - Time periods are all kept, in time order.
   - `Missing` and `Other` always come last.

`missing()` counts, per measure, messages that had no value for it, so the UI can say "12 messages had no total".

## 4. Limits that protect the app

| Limit | Value | Past it |
|---|---|---|
| Distinct x groups tracked | 20,000 | New values go to `Other` |
| `top` | 1 to 100 | Clamped |
| Measures per chart | 8 | `SpecError` |
| x fields combined | 3 | `SpecError` |
| Group keys one message adds to an axis | 100 | Extra keys dropped |
| Characters of a text value kept as a group name | 200 | Cut |
| Values kept by `Median` and `Distinct`, across the whole chart | 1,000,000 | Result becomes **approximate**; `approximate()` says so |
| Infinity and NaN | skipped | One bad value cannot poison a sum |

The caller adds its own bounds on how many messages and how long to read: the desktop reads at most 500,000
messages or 20 seconds per chart (`MAX_CHART_MESSAGES`, `CHART_TIME_BUDGET` in `messages/service.rs`).

## 5. Module reference

| File | What it holds |
|---|---|
| `lib.rs` | Public types: `ChartSpec`, `Dimension`, `Measure`, `Aggregate`, `TimeBucket`, `GroupKey`, `ChartRow`, `SpecError` |
| `chart.rs` | `Chart`, the group map, limits, `rows()` |
| `chart/axis.rs` | `Axis`, `x_keys`: which groups a message belongs to, including combos |
| `chart/measure.rs` | `MeasureSpec`, `Samples`, `Acc` (the per-group accumulator), `Budget` |
| `chart/rank.rs` | `order` and `fold_rare`: sorting groups and merging the rest into `Other` |
| `chart/value.rs` | JSON value to number, text or time; `bucket_start` |

## 6. Where it is used

`kui_desktop` `messages/service.rs::chart` reads a topic range in chunks, feeds each message to `Chart::add`, and
returns the rows with `matched`, `missing` and `approximate` as `ChartData`. The same messages can be filtered by
an MQL query first. `export_chart` (`chart_export.rs`) validates a CSV or PNG the UI sends back, before writing.

```bash
cargo test -p kui_dataviz
```

## 7. How to change things

| To... | Do this |
|---|---|
| Add an aggregate | Add a variant to `Aggregate`, handle it in `MeasureSpec::samples` and `Acc::add` / `Acc::result` (the `match` is exhaustive), mirror it in `frontend/features/dataviz/types.ts` |
| Add a time bucket | Add a variant to `TimeBucket` and handle it in `bucket_start` |
| Change a limit | Change the constant in `chart.rs`, `axis.rs`, `measure.rs` or `value.rs`, and the table above |
| Change request or row shapes | Change `lib.rs` and the frontend's `types.ts` in the same commit |

Rust types here are mirrored by hand in `frontend/features/dataviz/types.ts`. Keep them in step.

## 8. The frontend: from fields to pixels

The Data viz page (`frontend/features/dataviz/`) charts the messages of one topic. The user drags fields onto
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

### Fields

`useTopicFields` (from the `messages` feature) samples the newest messages of the topic and builds a
`FieldCatalog`. `chartFields` turns it into the field list, most common fields first, with a `FieldKind` for each:

- `number`: values are numbers. Dropped on Y, these are summed by default.
- `time`: the built-in `timestamp`, or strings that all look like dates (`2026-10-01`, `2026-10-01T08:00:00Z`).
  On X these are bucketed (by day by default).
- `text`: everything else, including booleans and built-ins such as `partition`. They are grouped by value.

Objects and arrays aren't listed, but their leaf fields are. `offset` is skipped.

### The spec

`ChartSpec` (`spec.ts`) is all the state a chart has. The drag-and-drop UI only ever edits it, through
`dropField`, `withXFields` and plain updates. The draft lives in a per-cluster Zustand store (`spec-store.ts`)
that keeps an undo history, so every change can be undone.

| Shelf | Spec field | Rules |
| --- | --- | --- |
| X axis | `x`, `xMore` | Up to `MAX_X_FIELDS` (3). Two or more fields make each group a combination. |
| Y axis | `measures` | Up to `MAX_MEASURES` (4). Dropping onto a full shelf replaces the last measure. |

`aggregatesFor` limits which aggregates a measure can use. Text fields can only use `count` and `distinct`.
Number fields can use any of them.

Other settings: `range` (latest N, since N hours, or the whole topic), `filter` (MQL), `chart` (`null` picks
the type automatically), `top`, `legend`, `sort` and `palette`. `legend`, `sort`, `palette` and `xMore` are
optional, so charts saved before those settings existed still load.

#### Choosing the chart type

`chartType(spec)` picks the chart that gets drawn:

- With no x field, the chart is `"number"` (a row of stat cards).
- If the user picked a type, that type is used.
- Otherwise it's a `line` when the x axis is a single bucketed time field (`isTimeAxis`), and a `bar` in every
  other case.

`chartConflict` explains why a picked type can't show the spec. A funnel draws one stage per x
group, so it can't have more than one x field, and a running total only adds up counts and sums. `missingPart` returns the empty-state message
while the spec has no topic or no measure.

#### Building the request

`toRequest(spec, now)` turns the spec into the `ChartRequest` that Rust aggregates. It returns `null` while
`missingPart` says the spec is incomplete. It also works out the range: `since` becomes
`from: "timestamp"` with `now - hours`, and every range is capped at `MAX_MESSAGES` (500,000, mirroring
`MAX_CHART_MESSAGES` in Rust). Slots become plain `{ field, bucket }` dimensions, and the filter is trimmed,
with an empty filter sent as `null`.

### Fetching

`useChartData` (`queries.ts`) calls `chart_messages` through `dataVizApi.chart`. Some details:

- The **query key is the spec, not the request**. `toRequest` runs inside `queryFn` with `Date.now()`, so
  "Last 24 hours" is measured from when the read starts rather than recomputed on every render.
- `enabled` is `toRequest(spec, 0) !== null`, so an incomplete chart never reaches Rust.
- `staleTime: Infinity`, because a scan is expensive. It reads again only when the spec changes or the user
  clicks refresh. `keepPreviousData` keeps the old chart on screen, under an overlay that shows a random loading phrase (`loading-phrases.ts`).

Rust (`crates/kui_desktop/src/features/messages/service.rs` and `crates/kui_dataviz`) reads in chunks of
500 messages and drops each message once it has been added. It stops at the limit or after 20 seconds.
The result (`ChartData`, mirrored in `types.ts`) is already limited and ordered:

- `rows`: one `ChartRow` per x group, with one value per measure (`null` when no message had a
  number for it). The rows are sorted by x.
- Categorical x groups beyond `top` are merged into an `Other` key. A time axis keeps
  every period, in time order. Categories are sorted by the first measure, largest first, followed by
  `(none)` (`missing`) and then `Other`.
- `GroupKey` is `text`, `time` (period start in epoch ms), `missing`, `other`, or `combo` (one part per
  x field).
- `scanned`, `matched`, `missing[]`, `stop` and `approximate` feed the summary line under the chart
  (`ScanSummary`).

### Rows to plot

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
2. **`sortRows`** (only when `spec.sort` is set). It reorders the x groups by the first measure's value or by label. `(none)` and `Other` stay last.
3. **Reshape** (`byMeasure`). Each point gets one key per measure (`m0`, `m1`, …).

Labels come from `xLabel` / `groupLabel`. Text is shown as is, and empty text as `(empty)`. Time is shown in UTC
at the bucket's precision (`periodLabel`), `missing` as `(none)`, `other` as `Other`, and a combo as its parts
joined with ` · `.

`plotTable(plot, xHeader(spec))` turns the same plot into columns and rows, so the table view and the CSV export
show exactly what the chart draws.

### Rendering

`DataVizPage` computes `plot` with `useMemo` from `chart.data` and `spec`. `ChartArea` then shows one of these:
the empty state, the conflict message, `DataTable` (capped at 500 rows), or `DataVizChart`.

`DataVizChart` switches on `chartType(spec)`:

| Type | View | What it draws |
| --- | --- | --- |
| `number` | `Numbers` | One `StatCard` per series from the single point |
| `bar`, `hbar`, `line`, `area`, `stacked`, `cumulative` | `AxisView` | One `Bar` / `Line` / `Area` per `plot.series` against `label`; `stacked` piles the bars up, and `cumulative` is an area over the running totals `toPlot` computes |
| `funnel` | `FunnelView` | One stage per point of the first series, in plot order, with empty and zero stages dropped |

Details:

- **Axes.** Long category ticks are cut to 16 characters (the tooltip shows them in full). Value axes use compact
  number formatting. Line dots are drawn only up to 40 points, and lines use `connectNulls`.
- **Legend.** `legendFor` places it where the user chose. It is hidden when there is only one series, since the
  axis label already says what it is.
- **Drill-down.** A click reports the index of a point (`clickedPoint` reads Recharts' `activeTooltipIndex`,
  and stages carry their original `point` index). `drillFilter(spec, plot.groups[i])` turns that group into
  an MQL condition (`path = 'x'`, `path IS NULL`, or a `>= … AND < …` period range) and ANDs it onto the
  filter. `Other`, and keys Rust cut at 200 characters, can't be matched back to a condition, so clicking them
  does nothing.

#### Colours

Colours go through CSS variables at three levels:

1. `seriesColor(i)` returns `var(--chart-N)`, cycling through 8 colours. `Other` and `(none)` always get
   `var(--muted-foreground)`, so they read as leftovers.
2. shadcn's `ChartContainer` (`components/ui/chart.tsx`) gets a `ChartConfig` keyed by series key and writes
   `--color-s0: var(--chart-1)` and so on. The marks then use `fill="var(--color-s0)"`.
3. `--chart-1…8` are defined for light and dark in `frontend/index.css`. A `data-palette="ocean"` (etc.)
   attribute on the chart card overrides them, which is how `spec.palette` takes effect. `PaletteSwatch`
   in the picker uses the same attribute.

Because the series keys are generated by us (`m1`, `p3`), the CSS the chart writes never contains message
data. Labels from messages are rendered only as React/SVG text, so they are escaped. See "Treat message keys,
values and headers as untrusted" in [CODE_STANDARDS.md](CODE_STANDARDS.md#security).

### Export and saving

- **PNG.** `exportAs` takes the rendered `svg.recharts-surface` from the card and rasterizes it with `svgToPng`
  on the card's computed background colour. `export_chart` then asks the user where to save it. This is only
  offered in the chart view, for a drawable, non-number chart.
- **CSV.** `toCsv` of `plotTable`, the same data the table view shows.
- **Saved charts.** These store the `ChartSpec` (not the data) in `settings.json` under `kui.charts`. On load,
  `isSavedChart` / `isChartSpec` check every entry, because the file may be old or edited by hand. Opening a
  saved chart resets the undo history to its spec.

### Adding a chart type

1. Add the variant to `ChartType` in `spec.ts` and to `CHARTS` in `saved.ts`, so saved charts using it pass
   validation.
2. If the new type can't show several x fields, extend `chartConflict`.
3. Add a case to the `switch` in `DataVizChart`. The switch is exhaustive, so `tsc` lists every place left to
   update. Draw from `plot.points` / `plot.series` and colour with `var(--color-<key>)`.
4. Add an entry, with an icon from `icons`, to `CHART_TYPES` in `dataviz-page.tsx`.

New reshaping rules belong in `plot.ts` with a case in `plot.test.ts`, not in the component.
