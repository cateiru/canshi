import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BirthdayIcon,
  BroomIcon,
  FeedingIcon,
  PoopIcon,
} from "../RecordIcons/RecordIcons";
import { CHART_STORIES } from "./charts/allChartStories";
import { HighlightCard } from "./HighlightCard";

const meta = {
  title: "ハイライト/HighlightCard",
  component: HighlightCard,
  args: {
    records: [{ name: "掃除", icon: BroomIcon }],
    text: "「おしっこシート」は、まだ掃除の記録がありません。",
    href: "#records",
  },
  argTypes: {
    records: { control: false },
    children: { control: false },
    linkComponent: { control: false },
  },
  decorators: [
    (Story, { name }) => (
      <div style={{ maxWidth: name === "All Charts" ? undefined : 376 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HighlightCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 移る先のないカード。右矢印を出さない */
export const WithoutLink: Story = {
  args: {
    records: [{ name: "誕生日", icon: BirthdayIcon }],
    text: "きょうは誕生日です。4歳になりました。",
    href: undefined,
  },
};

/** 2 つの記録をまたぐカード。長い文は、省略せずに折り返す */
export const TwoRecordsAndLongText: Story = {
  args: {
    records: [
      { name: "ごはん", icon: FeedingIcon },
      { name: "うんち", icon: PoopIcon },
    ],
    text: "「スーパープレミアム グレインフリー 室内猫用 チキン＆サーモン 大容量パック」を始めて5日です。",
  },
};

/** すべてのグラフのストーリーを 1 ページに並べる */
export const AllCharts: Story = {
  render: () => (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))",
        alignItems: "start",
        gap: "var(--space-4)",
      }}
    >
      {CHART_STORIES.flatMap(({ chart, stories }) =>
        Object.entries(stories).map(([name, ChartStory]) => (
          <ChartStory key={`${chart} ${name}`} />
        )),
      )}
    </div>
  ),
};
