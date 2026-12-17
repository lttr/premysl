import { mountSuspended } from "@nuxt/test-utils/runtime"
import { describe, expect, it } from "vitest"
import { UApp } from "#components"
import Chart from "~/components/chat/tool/Chart.vue"
import type { ChartUIToolInvocation } from "#shared/utils/tools/chart"

// UChart's tooltip needs the providers UApp sets up, as in app.vue.
const mountChart = async (invocation: ChartUIToolInvocation) =>
  mountSuspended(defineComponent(() => () => h(UApp, null, () => h(Chart, { invocation }))))

const input = {
  title: "Monthly visitors",
  xKey: "month",
  data: [
    { month: "Jan", web: 1200 },
    { month: "Feb", web: 1500 },
  ],
  series: [{ key: "web", name: "Web", color: "#3b82f6" }],
  xLabel: "Month",
  yLabel: "Visitors",
}

describe("Chart", () => {
  it("renders the title of a finished chart", async () => {
    const invocation: ChartUIToolInvocation = {
      toolCallId: "t1",
      state: "output-available",
      input,
      output: input,
    }
    const wrapper = await mountChart(invocation)
    expect(wrapper.text()).toContain("Monthly visitors")
  })

  it("explains a failed chart", async () => {
    const invocation: ChartUIToolInvocation = {
      toolCallId: "t1",
      state: "output-error",
      input,
      errorText: "boom",
    }
    const wrapper = await mountChart(invocation)
    expect(wrapper.text()).toContain("Can't generate chart")
  })
})
