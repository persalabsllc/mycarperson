import { SavedPeople } from "@/components/saved-people";
import { listPublicPeople } from "@/lib/published-directory";
import { exampleCards } from "@/lib/public-people";
export const dynamic = "force-dynamic";
export const metadata = { title: "Your saved people" };
export default async function SavedPage() {
  return (
    <SavedPeople members={[...(await listPublicPeople()), ...exampleCards]} />
  );
}
