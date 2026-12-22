/**
 * Charts example: bar charts of signups per month and revenue by payment method.
 * @stability unstable
 * @since 0.0.1
 */
import { Chart, ChartCard, type ChartSeries } from "@envoyos/ui/chart"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const SIGNUPS = [640, 720, 690, 910, 1_040, 980, 1_210, 1_330, 1_280, 1_470, 1_590, 1_720]

const SIGNUP_SERIES: ReadonlyArray<ChartSeries> = [{ key: "signups", label: "Signups", values: SIGNUPS, color: "leaf" }]

const METHODS = ["Card", "Bank transfer", "PayPal"]

const REVENUE = [1_560, 9_800, 3_200]

const REVENUE_SERIES: ReadonlyArray<ChartSeries> = [{ key: "revenue", label: "Revenue", values: REVENUE, color: "sky" }]

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0)

const formatNumber = (value: number) => value.toLocaleString()

const formatMoney = (value: number) => `$${value.toLocaleString()}`

/**
 * Bar charts of signups per month and revenue by payment method.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Bars() {
  return (
    <div className="grid w-full gap-4">
      <ChartCard title="Signups this year" value={formatNumber(sum(SIGNUPS))}>
        <Chart
          type="bar"
          labels={MONTHS}
          series={SIGNUP_SERIES}
          label="Signups per month, last 12 months"
          format={formatNumber}
          height={220}
        />
      </ChartCard>
      <ChartCard title="Revenue by payment method" value={formatMoney(sum(REVENUE))}>
        <Chart
          type="bar"
          labels={METHODS}
          series={REVENUE_SERIES}
          label="Paid revenue by payment method"
          format={formatMoney}
          height={220}
        />
      </ChartCard>
    </div>
  )
}
