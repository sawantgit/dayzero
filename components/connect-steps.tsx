import { CopyField } from "./copy";
export function ConnectSteps({ url }: { url: string }) {
  return (
    <ol className="max-w-2xl list-decimal space-y-5 pl-5 text-sm marker:font-medium marker:text-accent-text">
      <li className="pl-2"><p className="mb-2">Copy the DayZero address.</p><CopyField value={url} label="MCP address" /></li>
      <li className="pl-2">In Claude, open Settings, then Connectors, and add a custom connector. Paste the address and leave the advanced fields empty.</li>
      <li className="pl-2">Select Connect. DayZero opens and asks you to allow access. Log in if you need to.</li>
      <li className="pl-2"><p>Start a chat and describe what you want to open. For example:</p><p className="mt-2 border-l-2 border-accent pl-3">I want to open a speciality coffee shop in Bengaluru with a budget of ₹10 lakh and launch within four months. Help me organise everything in DayZero.</p></li>
    </ol>
  );
}
