import { Directory } from "@/components/directory";
import { exampleCards } from "@/lib/public-people";

export const metadata = {
  title: "Example profiles",
  robots: { index: false, follow: false },
};
export default function Examples() {
  return <Directory members={exampleCards} examples />;
}
