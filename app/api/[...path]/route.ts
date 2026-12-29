import { handle } from "@/lib/api";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
type P = { params: Promise<{ path: string[] }> };
const h = async (req: Request, { params }: P) => handle(req, (await params).path.join("/"));
export { h as GET, h as POST, h as PATCH, h as DELETE };
