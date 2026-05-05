/**
 * Mock Agent Chat Data — Provides mock responses for the agent chat sidebar.
 */

/** Standard conversational responses */
export const agentChatResponses: Record<string, string> = {
  "How do I add a new source to my pipeline?": "To add a new source, click the 'Source / Target' button in the toolbar, then select a connector type (e.g., BigQuery, Postgres). You'll be guided through selecting a database, schema, and table. The source node will appear on your canvas ready to connect.",
  "What transformations are available?": "You have several transformation options:\n\n• **Prepare** — Data cleansing, deduplication, filtering\n• **Join** — Merge datasets using keys\n• **Parse** — Regex extraction, text splitting\n• **Rules** — Validation, business logic, compliance\n• **Custom** — SQL statements, scripts, stored procedures\n\nClick any toolbar button to see the full list.",
  "How do I schedule this pipeline?": "To schedule your pipeline:\n\n1. Click 'Publish' to save your pipeline\n2. Go to the Scheduling page from the left sidebar\n3. Set your cron expression or interval\n4. Configure retry policies and alerts\n\nYou can also use the 'Dry Run' button to test before scheduling.",
};

/** Plan mode responses — structured step-by-step plans */
export const agentChatPlanResponses: Record<string, string> = {
  "How do I add a new source to my pipeline?": "**Plan: Add Source to Pipeline**\n\n1. ✅ Open Source/Target panel from toolbar\n2. ⬜ Select connector type (BigQuery, Postgres, etc.)\n3. ⬜ Configure connection credentials\n4. ⬜ Select database and schema\n5. ⬜ Choose table and columns\n6. ⬜ Place source node on canvas\n7. ⬜ Connect to Start node\n\nShall I execute this plan?",
  "What transformations are available?": "**Plan: Review Available Transformations**\n\n1. ✅ Analyze current pipeline structure\n2. ⬜ List transformation categories:\n   - Prepare (cleansing, dedup, filter)\n   - Join/Parse (merge, regex, split)\n   - Logic (if/else, loops, iterators)\n   - DDL (create table, alter, truncate)\n3. ⬜ Recommend transformations based on your data flow\n4. ⬜ Add selected transformation to canvas\n\nWhich category interests you?",
  "How do I schedule this pipeline?": "**Plan: Schedule Pipeline**\n\n1. ⬜ Validate pipeline (run dry-run first)\n2. ⬜ Publish pipeline to production\n3. ⬜ Navigate to Scheduling page\n4. ⬜ Configure schedule:\n   - Frequency: Daily/Hourly/Custom cron\n   - Start time\n   - Timezone\n5. ⬜ Set retry policy (max 3 retries)\n6. ⬜ Configure failure alerts\n7. ⬜ Activate schedule\n\nReady to proceed?",
};

/** Default fallback responses */
export const agentChatDefaultResponse = "I've analyzed your request. Based on your pipeline configuration, I'd recommend reviewing the data flow between your source and transform nodes. Would you like me to suggest specific optimizations?";

export const agentChatDefaultPlanResponse = "**Plan: Execute Request**\n\n1. ⬜ Analyze your request\n2. ⬜ Break down into steps\n3. ⬜ Execute each step sequentially\n4. ⬜ Validate results\n\nProceeding with plan...";

/** Suggested questions shown in the empty state */
export const agentChatSuggestedQuestions = Object.keys(agentChatResponses);

/** Get a mock response based on the question and mode */
export function getAgentChatMockResponse(question: string, isPlanMode: boolean): string {
  if (isPlanMode) {
    return agentChatPlanResponses[question] || agentChatDefaultPlanResponse;
  }
  return agentChatResponses[question] || agentChatDefaultResponse;
}
