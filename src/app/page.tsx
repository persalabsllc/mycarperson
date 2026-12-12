import { Directory } from "@/components/directory";
import { listPublicPeople } from "@/lib/published-directory";

export const metadata = { robots: { index: true, follow: true } };
export const dynamic = "force-dynamic";
export default async function Home() {
  return <Directory members={await listPublicPeople()} />;
}
