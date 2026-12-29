/** Fixed starting plans. Nothing here is generated: the same choices always give the same plan. */
export const DEFAULT_PHASES = [
  { name: "Business validation", description: "Confirm that people want this before you spend on it." },
  { name: "Planning and financial preparation", description: "Decide the model, the numbers and where the money comes from." },
  { name: "Legal and administrative preparation", description: "Register the business and open what depends on it." },
  { name: "Location and infrastructure", description: "Secure the place, the tools and the setup you work from." },
  { name: "Suppliers and procurement", description: "Choose who you buy from and get the essentials in." },
  { name: "Branding and marketing preparation", description: "Name, look and first audience." },
  { name: "Hiring and operations", description: "People, roles and how a normal day runs." },
  { name: "Pre-launch verification", description: "Test everything while mistakes are still cheap." },
  { name: "Launch", description: "Open, then watch the first days closely." },
] as const;

type T = {
  key: string; phase: number; title: string; description: string; category: string;
  priority?: "low" | "medium" | "high" | "urgent";
  /** Where the deadline falls between today (0) and launch (1). */
  at: number; deps?: string[];
};

const BASE: T[] = [
  { key: "customers", phase: 0, title: "Talk to 15 potential customers", description: "Ask what they use today, what they pay and what annoys them. Write down their words.", category: "Research", priority: "high", at: 0.08 },
  { key: "competitors", phase: 0, title: "Compare five competitors", description: "Record prices, strengths and gaps for each.", category: "Research", at: 0.08 },
  { key: "decision", phase: 0, title: "Decide whether to go ahead", description: "Write one paragraph: who it is for, why they would choose you, and what would make you stop.", category: "Decision", priority: "high", at: 0.12, deps: ["customers", "competitors"] },
  { key: "costs", phase: 1, title: "List one-off and monthly costs", description: "Add each one to the budget so the totals stay current.", category: "Finance", priority: "high", at: 0.18, deps: ["decision"] },
  { key: "breakeven", phase: 1, title: "Work out the break-even point", description: "Monthly fixed costs divided by the margin on an average sale.", category: "Finance", at: 0.22, deps: ["costs"] },
  { key: "funding", phase: 1, title: "Confirm where the money comes from", description: "Savings, family, a loan or a partner. Keep a reserve for the first slow months.", category: "Finance", priority: "high", at: 0.25, deps: ["costs"] },
  { key: "structure", phase: 2, title: "Choose a business structure", description: "For example sole proprietorship, partnership, LLP or private limited company. Ask an accountant which fits.", category: "Legal", priority: "high", at: 0.25, deps: ["decision"] },
  { key: "register", phase: 2, title: "Register the business", description: "Keep the registration certificate in this journey's documents.", category: "Legal", priority: "urgent", at: 0.35, deps: ["structure"] },
  { key: "tax", phase: 2, title: "Check tax registration", description: "Confirm with an accountant whether you need to register for GST or its local equivalent, and when.", category: "Legal", at: 0.42, deps: ["register"] },
  { key: "bank", phase: 2, title: "Open a business bank account", description: "Banks usually ask for the registration certificate, tax ID and address proof.", category: "Finance", priority: "high", at: 0.45, deps: ["register"] },
  { key: "payments", phase: 3, title: "Set up payment collection", description: "Card, UPI or online payments, settled into the business account.", category: "Operations", priority: "high", at: 0.6, deps: ["bank"] },
  { key: "suppliers", phase: 4, title: "Get quotes from three suppliers", description: "Compare price, minimum order, delivery time and credit terms.", category: "Procurement", at: 0.45, deps: ["costs"] },
  { key: "name", phase: 5, title: "Settle the name and check it is free", description: "Check company names, trademarks, domains and social handles before printing anything.", category: "Brand", priority: "high", at: 0.25, deps: ["decision"] },
  { key: "identity", phase: 5, title: "Create the logo and basic brand", description: "Logo, two colours, one typeface and a short description of what you do.", category: "Brand", at: 0.45, deps: ["name"] },
  { key: "online", phase: 5, title: "Publish your online presence", description: "A business profile, one social account and a page with hours, prices and contact.", category: "Marketing", at: 0.7, deps: ["identity"] },
  { key: "roles", phase: 6, title: "Decide who does what", description: "List the jobs in a normal week and put a name against each.", category: "People", at: 0.5, deps: ["funding"] },
  { key: "routine", phase: 6, title: "Write the daily operating routine", description: "Opening, serving, closing and what to do when something goes wrong.", category: "Operations", at: 0.78, deps: ["roles"] },
  { key: "trial", phase: 7, title: "Run a full trial with friendly customers", description: "Go through a real sale from start to finish, including payment and a refund.", category: "Testing", priority: "high", at: 0.9, deps: ["payments", "routine"] },
  { key: "fix", phase: 7, title: "Fix what the trial showed", description: "Only the things that would lose a customer or money.", category: "Testing", priority: "high", at: 0.95, deps: ["trial"] },
  { key: "announce", phase: 8, title: "Announce the opening", description: "Tell the people you spoke to at the start first.", category: "Marketing", at: 0.97, deps: ["online", "fix"] },
  { key: "open", phase: 8, title: "Open for business", description: "Day 0.", category: "Launch", priority: "urgent", at: 1, deps: ["fix"] },
];

export type Template = { id: string; name: string; businessType: string; summary: string; tasks: T[] };

const premises: T[] = [
  { key: "site", phase: 3, title: "Shortlist and visit three locations", description: "Count passers-by at the hours you would be open. Note rent, deposit and lock-in.", category: "Premises", priority: "high", at: 0.25, deps: ["costs"] },
  { key: "lease", phase: 3, title: "Sign the lease", description: "Confirm the premises can legally be used for this business before signing.", category: "Premises", priority: "urgent", at: 0.4, deps: ["site", "funding"] },
  { key: "fitout", phase: 3, title: "Complete the fit-out", description: "Electrics, plumbing, furniture and signage.", category: "Premises", priority: "high", at: 0.75, deps: ["lease"] },
];

export const TEMPLATES: Template[] = [
  { id: "cafe", name: "Café or coffee shop", businessType: "Café", summary: "Premises, food licensing, equipment, menu and floor staff.", tasks: [
    ...premises,
    { key: "food", phase: 2, title: "Apply for the food business licence", description: "In India this is FSSAI registration or a licence, depending on turnover. Check local rules elsewhere.", category: "Legal", priority: "urgent", at: 0.5, deps: ["register", "lease"] },
    { key: "local", phase: 2, title: "Confirm local trade and fire requirements", description: "Ask the municipal office which permissions apply to your address and seating.", category: "Legal", priority: "high", at: 0.55, deps: ["lease"] },
    { key: "machine", phase: 4, title: "Order the coffee machine and grinder", description: "Compare buying, leasing and refurbished. Confirm installation and service.", category: "Equipment", priority: "high", at: 0.5, deps: ["suppliers", "lease"] },
    { key: "menu", phase: 6, title: "Fix the opening menu and prices", description: "Cost every item. Start small.", category: "Product", at: 0.65, deps: ["suppliers"] },
    { key: "staff", phase: 6, title: "Hire and train baristas", description: "Allow two weeks for training on your own machine.", category: "People", priority: "high", at: 0.8, deps: ["roles", "machine"] },
  ] },
  { id: "clothing", name: "Clothing brand", businessType: "Clothing brand", summary: "Samples, sizing, a first production run and an online store.", tasks: [
    { key: "designs", phase: 4, title: "Finalise the first collection", description: "Three to six pieces is enough to learn from.", category: "Product", priority: "high", at: 0.3, deps: ["decision"] },
    { key: "samples", phase: 4, title: "Make and fit-test samples", description: "Wash them, wear them, and check every size on a real person.", category: "Product", priority: "high", at: 0.5, deps: ["designs", "suppliers"] },
    { key: "run", phase: 4, title: "Place the first production order", description: "Agree quality checks and what happens to defects in writing.", category: "Procurement", priority: "urgent", at: 0.65, deps: ["samples", "funding"] },
    { key: "store", phase: 3, title: "Set up the online store", description: "Product pages, size guide, shipping rates and returns policy.", category: "Operations", at: 0.75, deps: ["payments", "identity"] },
    { key: "shoot", phase: 5, title: "Photograph the collection", description: "Front, back, detail and worn, for every piece.", category: "Marketing", at: 0.72, deps: ["samples"] },
  ] },
  { id: "agency", name: "Digital agency", businessType: "Digital agency", summary: "Services, pricing, contracts, a portfolio and the first clients.", tasks: [
    { key: "services", phase: 1, title: "Define services and prices", description: "Three packages at most, each with a clear result and scope.", category: "Product", priority: "high", at: 0.2, deps: ["decision"] },
    { key: "contract", phase: 2, title: "Prepare a client agreement", description: "Scope, payment terms, revisions and ownership. Have a lawyer review it.", category: "Legal", priority: "high", at: 0.4, deps: ["services"] },
    { key: "portfolio", phase: 5, title: "Publish three portfolio pieces", description: "Show the problem, what you did and the result.", category: "Marketing", priority: "high", at: 0.6, deps: ["identity"] },
    { key: "leads", phase: 5, title: "Contact 30 potential clients", description: "Personal messages to businesses you can clearly help.", category: "Sales", priority: "high", at: 0.8, deps: ["portfolio", "contract"] },
  ] },
  { id: "retail", name: "Retail store", businessType: "Retail store", summary: "Premises, opening stock, billing and shop staff.", tasks: [
    ...premises,
    { key: "shop", phase: 2, title: "Register the shop with local authorities", description: "In India, check the Shops and Establishments rules for your state.", category: "Legal", priority: "high", at: 0.5, deps: ["lease", "register"] },
    { key: "stock", phase: 4, title: "Order opening stock", description: "Start with fewer lines and reorder what sells.", category: "Procurement", priority: "high", at: 0.7, deps: ["suppliers", "lease"] },
    { key: "billing", phase: 3, title: "Set up billing and stock tracking", description: "Load every item with its cost, price and tax rate.", category: "Operations", at: 0.8, deps: ["stock"] },
    { key: "staff", phase: 6, title: "Hire and train shop staff", description: "Billing, returns and closing the till.", category: "People", at: 0.8, deps: ["roles"] },
  ] },
  { id: "consultancy", name: "Consultancy", businessType: "Consultancy", summary: "A focused offer, engagement terms and a way to be found.", tasks: [
    { key: "offer", phase: 1, title: "Write a one-page offer", description: "Who it is for, the problem, how you work and what it costs.", category: "Product", priority: "high", at: 0.2, deps: ["decision"] },
    { key: "terms", phase: 2, title: "Prepare engagement terms", description: "Scope, fees, confidentiality and liability. Have a lawyer review it.", category: "Legal", priority: "high", at: 0.4, deps: ["offer"] },
    { key: "insurance", phase: 2, title: "Check professional insurance", description: "Some clients require it before they sign.", category: "Legal", at: 0.5, deps: ["register"] },
    { key: "pilot", phase: 7, title: "Complete one pilot engagement", description: "Agree on a reference in return for a lower fee.", category: "Sales", priority: "high", at: 0.85, deps: ["terms"] },
  ] },
  { id: "home", name: "Home-based business", businessType: "Home-based business", summary: "Working from home legally, packaging, delivery and first orders.", tasks: [
    { key: "homeok", phase: 2, title: "Confirm you can run this from home", description: "Check the lease or housing society rules, and any licence your product needs.", category: "Legal", priority: "high", at: 0.2, deps: ["decision"] },
    { key: "space", phase: 3, title: "Set up a dedicated work area", description: "Separate storage, work surface and packing space.", category: "Premises", at: 0.45, deps: ["homeok"] },
    { key: "packaging", phase: 4, title: "Choose and test packaging", description: "Send a parcel to yourself and see how it arrives.", category: "Procurement", at: 0.6, deps: ["suppliers"] },
    { key: "delivery", phase: 6, title: "Arrange delivery", description: "Compare couriers on price, pick-up and damage claims.", category: "Operations", at: 0.7, deps: ["packaging"] },
  ] },
  { id: "general", name: "Any small business", businessType: "", summary: "The nine phases with the steps almost every new business shares.", tasks: [] },
];

export const getTemplate = (id: string) => TEMPLATES.find((t) => t.id === id);

/** Base and category tasks merged, in deadline order within each phase. */
export function templateTasks(t: Template): T[] {
  return [...BASE, ...t.tasks].sort((a, b) => a.phase - b.phase || a.at - b.at);
}
