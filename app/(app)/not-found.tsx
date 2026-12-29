import { ButtonLink, Empty } from "@/components/ui";
export default function NotFound() {
  return <Empty title="This page isn't available" action={<ButtonLink href="/journeys">See my journeys</ButtonLink>}>It may have been deleted, or it belongs to another account.</Empty>;
}
