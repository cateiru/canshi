import { testAdminPages } from "./pages";

testAdminPages([
  // シードの ChatGPT との接続と、アイコンを設定していないプロバイダー（agent.example.com）との接続を表示する
  { title: "AIとの接続", path: "/ai-connections" },
]);
