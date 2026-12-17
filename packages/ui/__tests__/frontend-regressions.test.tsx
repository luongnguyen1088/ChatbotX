import { act, StrictMode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { Pie, PieChart } from "recharts"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { DonutChart } from "../src/components/charts/donut-chart"
import { ChartContainer } from "../src/components/ui/chart"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/ui/select"

const REF_LOOP_ERROR = /Maximum update depth|Minified React error #185/i
const DIMENSION_WARNING = /width\(-1\)|height\(-1\)|should be greater than 0/

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        /* Measurements stay pending to exercise initial dimensions. */
      }
      unobserve() {
        /* Measurements stay pending to exercise initial dimensions. */
      }
      disconnect() {
        /* No observer subscription in jsdom. */
      }
    },
  )
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    width: 520,
    height: 300,
    top: 0,
    left: 0,
    right: 520,
    bottom: 300,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(() => root.unmount())
  host.remove()
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test.each([
  "popper",
  "item-aligned",
] as const)("open Select selects an item without a React ref loop (%s)", async (position) => {
  const onValueChange = vi.fn()
  const error = vi.spyOn(console, "error")
  await act(() => {
    root.render(
      <StrictMode>
        <Select defaultOpen defaultValue="first" onValueChange={onValueChange}>
          <SelectTrigger aria-label="Choice">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position={position}>
            <SelectItem value="first">First</SelectItem>
            <SelectItem value="second">Second</SelectItem>
          </SelectContent>
        </Select>
      </StrictMode>,
    )
  })
  const second = document.querySelector(
    '[role="option"][data-state="unchecked"]',
  )
  expect(second?.textContent).toBe("Second")
  await act(() => {
    second?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    )
  })
  expect(onValueChange).toHaveBeenCalledWith("second")
  expect(host.querySelector('[role="combobox"]')?.textContent).toContain(
    "Second",
  )
  expect(error.mock.calls.flat().join(" ")).not.toMatch(REF_LOOP_ERROR)
})

test.each([
  "container",
  "donut",
  "empty donut",
])("%s renders one responsive container without negative dimension warnings", async (kind) => {
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  await act(() => {
    root.render(
      <StrictMode>
        {kind === "container" ? (
          <ChartContainer config={{}}>
            <PieChart>
              <Pie
                data={[{ value: 1 }]}
                dataKey="value"
                isAnimationActive={false}
              />
            </PieChart>
          </ChartContainer>
        ) : (
          <DonutChart
            data={kind === "empty donut" ? [] : [{ name: "First", value: 1 }]}
            title="Activity"
            valueLabel="Count"
          />
        )}
      </StrictMode>,
    )
  })
  expect(host.querySelectorAll(".recharts-responsive-container")).toHaveLength(
    1,
  )
  expect(
    host.querySelector(
      ".recharts-responsive-container .recharts-responsive-container",
    ),
  ).toBeNull()
  expect(
    host.querySelector('[data-slot="chart"]')?.classList.contains("min-w-0"),
  ).toBe(true)
  expect(host.querySelector("svg.recharts-surface")).not.toBeNull()
  expect(
    [...warn.mock.calls, ...error.mock.calls].flat().join(" "),
  ).not.toMatch(DIMENSION_WARNING)
})
