import { redirectLoader } from "@/presentation/navigation/redirectLoader";

/** 以前のホーム（`/home`）はなくし、ねこ一覧をトップにした。ブックマークなどの古い URL から来ても開けるようにする */
export const clientLoader = redirectLoader("/cats");

export default function HomePage() {
  return null;
}
